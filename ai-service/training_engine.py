import os
import time
import json
import threading
import torch
import psycopg2
from config import ModelConfig, DB_URI, SAVED_MODELS_DIR, get_device, ACTIVE_CANCELLATION_EVENTS
from model import CharTransformer
from tokenizer import CharTokenizer
from utils import setup_logger, format_duration, generate_job_summary, validate_text_data

logger = setup_logger("TrainingEngine")

class TransformerTrainer:
    """
    Main training interface that runs PyTorch optimization runs and connects
    directly to the shared database server to publish logs & checkpoints.
    """
    def __init__(self):
        self.tokenizer = CharTokenizer()
        self.device = get_device()
        os.makedirs(SAVED_MODELS_DIR, exist_ok=True)

    def _get_db_connection(self):
        return psycopg2.connect(DB_URI)

    def _update_job_status(self, cur, conn, job_id: str, status: str, progress: int, logs_append: str, model_path: str = None, history_json: str = None):
        """Helper to append logs, update progress, history points and status in Postgres"""
        if model_path and history_json:
            cur.execute(
                "UPDATE training_jobs SET status = %s, progress = %s, logs = logs || %s, model_path = %s, history = %s WHERE id = %s",
                (status, progress, logs_append, model_path, history_json, job_id)
            )
        elif history_json:
            cur.execute(
                "UPDATE training_jobs SET status = %s, progress = %s, logs = logs || %s, history = %s WHERE id = %s",
                (status, progress, logs_append, history_json, job_id)
            )
        elif model_path:
            cur.execute(
                "UPDATE training_jobs SET status = %s, progress = %s, logs = logs || %s, model_path = %s WHERE id = %s",
                (status, progress, logs_append, model_path, job_id)
            )
        else:
            cur.execute(
                "UPDATE training_jobs SET status = %s, progress = %s, logs = logs || %s WHERE id = %s",
                (status, progress, logs_append, job_id)
            )
        conn.commit()

    def load_dataset(self, dataset_path: str) -> str:
        """Reads training text from physical upload path"""
        if not os.path.exists(dataset_path):
            raise FileNotFoundError(f"Cannot find dataset file at {dataset_path}")
        
        ext = dataset_path.lower().split('.')[-1]
        
        try:
            if ext == 'json':
                import json
                with open(dataset_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                
                def extract_strings(obj):
                    if isinstance(obj, str):
                        return [obj]
                    elif isinstance(obj, dict):
                        res = []
                        for v in obj.values():
                            res.extend(extract_strings(v))
                        return res
                    elif isinstance(obj, list):
                        res = []
                        for item in obj:
                            res.extend(extract_strings(item))
                        return res
                    return []
                
                text_data = extract_strings(data)
                return "\n".join(text_data)
                
            elif ext == 'csv':
                import csv
                text_data = []
                with open(dataset_path, "r", encoding="utf-8") as f:
                    reader = csv.reader(f)
                    for row in reader:
                        text_data.extend([str(cell) for cell in row if cell])
                return "\n".join(text_data)
        except Exception as e:
            logger.warning(f"Failed to parse {ext} file, falling back to raw text. Error: {e}")
            pass
            
        with open(dataset_path, "r", encoding="utf-8") as f:
            text = f.read()
        return text

    def run_training_job(self, job_id: str, dataset_path: str, epochs: int, lr: float, batch_size: int = 8, context_window: int = 64, embed_dim: int = 64, layers: int = 4, heads: int = 4, dropout: float = 0.0):
        """
        Executes causal attention model optimizer updates
        using standard batched gradient steps. Updates DB in real-time.
        Supports thread-safe cancellation via ACTIVE_CANCELLATION_EVENTS.
        """
        from config import ACTIVE_CANCELLATION_EVENTS, ACTIVE_PAUSE_EVENTS
        
        # Register the cancellation and pause events for this job
        cancel_event = threading.Event()
        pause_event = threading.Event()
        ACTIVE_CANCELLATION_EVENTS[job_id] = cancel_event
        ACTIVE_PAUSE_EVENTS[job_id] = pause_event

        conn = None
        start_time = time.time()
        history_points = []
        try:
            conn = self._get_db_connection()
            cur = conn.cursor()

            # Step 1: Initialize status
            self._update_job_status(cur, conn, job_id, "running", 5, "Initializing CharTransformer Decoder stack...\n")

            # Step 2: Read dataset
            text = self.load_dataset(dataset_path)
            validation = validate_text_data(text)
            if not validation["is_valid"]:
                raise ValueError(validation["message"])

            # Cap the input for quick CPU operations
            raw_text = text[:3000]
            data_tensor = self.tokenizer.text_to_tensor(raw_text, device=self.device)

            self._update_job_status(cur, conn, job_id, "running", 10, "Tokenizing dataset corpus and loading batches...\n")

            # Step 3: Instantiate Model
            config = ModelConfig(
                vocab_size=self.tokenizer.vocab_size,
                batch_size=batch_size,
                block_size=context_window,
                n_embd=embed_dim,
                n_layer=layers,
                n_head=heads,
                dropout=dropout
            )
            model = CharTransformer(
                vocab_size=config.vocab_size,
                n_embd=config.n_embd,
                n_head=config.n_head,
                n_layer=config.n_layer,
                block_size=config.block_size,
                dropout=config.dropout
            ).to(self.device)

            optimizer = torch.optim.AdamW(model.parameters(), lr=lr)
            model.train()

            avg_loss = 0.0
            accuracy = 0.0

            # Step 4: Optimization loop
            for epoch in range(1, epochs + 1):
                # Pause logic check
                if pause_event.is_set():
                    self._update_job_status(cur, conn, job_id, "paused", int(((epoch-1)/epochs)*85) + 10, "\n[PAUSED]: Training paused by user. Waiting to resume...\n")
                    while pause_event.is_set():
                        if cancel_event.is_set():
                            break
                        time.sleep(1)
                    if not cancel_event.is_set():
                        self._update_job_status(cur, conn, job_id, "running", int(((epoch-1)/epochs)*85) + 10, "\n[RESUMED]: Training resumed by user.\n")

                # Check for cancellation before epoch calculations
                if cancel_event.is_set():
                    cancel_log = f"\n[WARNING]: Training job stopped by user command at epoch {epoch-1}.\n"
                    self._update_job_status(cur, conn, job_id, "failed", int(((epoch-1)/epochs)*85) + 10, cancel_log, history_json=json.dumps(history_points))
                    logger.warning(f"Job {job_id} cancelled by user.")
                    return

                epoch_loss = 0.0
                correct_tokens = 0
                total_tokens = 0

                for step in range(config.steps_per_epoch):
                    # Double check cancellation during step executions
                    if cancel_event.is_set():
                        cancel_log = f"\n[WARNING]: Training job stopped by user command during epoch {epoch} steps.\n"
                        self._update_job_status(cur, conn, job_id, "failed", int(((epoch-1)/epochs)*85) + 10, cancel_log, history_json=json.dumps(history_points))
                        logger.warning(f"Job {job_id} cancelled by user.")
                        return

                    xb, yb = self.tokenizer.get_batch(data_tensor, config.batch_size, config.block_size)
                    xb, yb = xb.to(self.device), yb.to(self.device)

                    logits, loss = model(xb, yb)
                    
                    optimizer.zero_grad()
                    loss.backward()
                    optimizer.step()

                    epoch_loss += loss.item()

                    # Compute precision
                    preds = torch.argmax(logits, dim=-1)
                    correct_tokens += (preds == yb).sum().item()
                    total_tokens += yb.numel()

                avg_loss = epoch_loss / config.steps_per_epoch
                accuracy = (correct_tokens / total_tokens) * 100
                progress = int((epoch / epochs) * 85) + 10 # scale from 10% to 95%

                epoch_log = f"Epoch {epoch}/{epochs} | Loss: {avg_loss:.4f} | Accuracy: {accuracy:.2f}%\n"
                
                # Append epoch data point to history tracking array
                history_points.append({
                    "epoch": epoch,
                    "loss": round(avg_loss, 4),
                    "accuracy": round(accuracy, 2)
                })

                # Write metrics and append logs to PostgreSQL
                self._update_job_status(cur, conn, job_id, "running", progress, epoch_log, history_json=json.dumps(history_points))

                # Auto-save Checkpoint Versioning
                if epoch == epochs // 2:
                    mid_filename = f"transformer-{job_id}-v1.pt"
                    mid_path = os.path.join(SAVED_MODELS_DIR, mid_filename)
                    torch.save(model.state_dict(), mid_path)
                    checkpoint_log = f"-> [AUTO-SAVE]: Midpoint model checkpoint v1.0 saved successfully.\n"
                    self._update_job_status(cur, conn, job_id, "running", progress, checkpoint_log)
                elif epoch == int(3 * epochs / 4):
                    three_quarter_filename = f"transformer-{job_id}-v2.pt"
                    three_quarter_path = os.path.join(SAVED_MODELS_DIR, three_quarter_filename)
                    torch.save(model.state_dict(), three_quarter_path)
                    checkpoint_log = f"-> [AUTO-SAVE]: 75% run model checkpoint v2.0 saved successfully.\n"
                    self._update_job_status(cur, conn, job_id, "running", progress, checkpoint_log)

                time.sleep(0.1)

            # Step 5: Save checkpoint pt file
            model_filename = f"transformer-{job_id}.pt"
            model_path = os.path.join(SAVED_MODELS_DIR, model_filename)
            torch.save(model.state_dict(), model_path)

            # Log final run telemetry
            duration_secs = time.time() - start_time
            summary_log = generate_job_summary(job_id, epochs, lr, duration_secs, avg_loss, accuracy)
            summary_log += f"Weight checkpoint saved to: {model_path}\nTraining Run Complete! 🎉\n"

            self._update_job_status(cur, conn, job_id, "completed", 100, summary_log, model_path, json.dumps(history_points))
            logger.info(f"Job {job_id} completed successfully. Saved weights model checkpoint to {model_path}.")

        except Exception as e:
            logger.error(f"Error in training thread for job {job_id}: {str(e)}")
            if conn:
                cur = conn.cursor()
                error_log = f"\n[CRITICAL ERROR]: {str(e)}\n"
                self._update_job_status(cur, conn, job_id, "failed", 0, error_log)
        finally:
            # Clean up active job registry
            ACTIVE_CANCELLATION_EVENTS.pop(job_id, None)
            if conn:
                conn.close()
