import os
import uuid
import threading
from typing import Optional, List
from fastapi import FastAPI, BackgroundTasks, Header, HTTPException, APIRouter, UploadFile, File, Form
from pydantic import BaseModel
import psycopg2

from config import DB_URI, ModelConfig, get_device
from model import CharTransformer
from tokenizer import CharTokenizer
from training_engine import TransformerTrainer
import health

app = FastAPI(title="Mini LLM AI Transformer Service", version="1.2.0")

# Mount the health diagnostics router
app.include_router(health.router)

# Instantiate the singleton tokenizer and trainer
tokenizer = CharTokenizer()
trainer = TransformerTrainer()

@app.on_event("startup")
async def create_tables():
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE TABLE IF NOT EXISTS training_jobs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID, dataset_id UUID, base_model VARCHAR(100) NOT NULL,
        epochs INT NOT NULL, learning_rate NUMERIC(6,5) NOT NULL,
        batch_size INT DEFAULT 8, context_window INT DEFAULT 64,
        embed_dim INT DEFAULT 64, layers INT DEFAULT 4, heads INT DEFAULT 4,
        dropout NUMERIC(3,2) DEFAULT 0.0, status VARCHAR(50) DEFAULT 'pending',
        progress INT DEFAULT 0, logs TEXT DEFAULT '', model_path VARCHAR(512),
        history JSONB DEFAULT '[]', created_at TIMESTAMP DEFAULT NOW()
      );
    """)
    conn.commit()
    conn.close()

@app.get('/health')
def health_check():
    return {"status": "ok", "service": "ai-service"}

# Database connectivity
def get_db_connection():
    return psycopg2.connect(DB_URI)

# Data Transfer Objects (DTOs)
class TokenizeRequest(BaseModel):
    text: str

class DetokenizeRequest(BaseModel):
    tokens: List[int]

class TrainRequest(BaseModel):
    dataset_id: str
    base_model: str
    epochs: int
    learning_rate: float
    batch_size: Optional[int] = 8
    context_window: Optional[int] = 64
    embed_dim: Optional[int] = 64
    layers: Optional[int] = 4
    heads: Optional[int] = 4
    dropout: Optional[float] = 0.0

class GenerateRequest(BaseModel):
    job_id: str
    prompt: str
    length: int
    temperature: float
    top_k: Optional[int] = None
    top_p: Optional[float] = None
    repetition_penalty: Optional[float] = 1.0


# ================= TOKENIZATION ENGINES =================

@app.post("/ai/tokenize")
async def tokenize_api(req: TokenizeRequest, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    
    stats = tokenizer.tokenize_with_stats(req.text)
    return stats

@app.post("/ai/detokenize")
async def detokenize_api(req: DetokenizeRequest, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
        
    text = tokenizer.decode(req.tokens)
    return {"text": text}

# ================= MODEL TRAINING ENGINE =================

def run_background_training(job_id: str, dataset_path: str, epochs: int, lr: float, batch_size: int = 8, context_window: int = 64, embed_dim: int = 64, layers: int = 4, heads: int = 4, dropout: float = 0.0):
    """Worker function executed inside FastAPI background tasks thread"""
    trainer.run_training_job(job_id, dataset_path, epochs, lr, batch_size, context_window, embed_dim, layers, heads, dropout)

@app.post("/ai/train")
async def train_model(req: TrainRequest, background_tasks: BackgroundTasks, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        # Retrieve dataset info
        cur.execute("SELECT file_path FROM datasets WHERE id = %s", (req.dataset_id,))
        dataset_res = cur.fetchone()
        if not dataset_res:
            raise HTTPException(status_code=404, detail="Dataset not found")

        dataset_path = dataset_res[0]

        # Fix relative file mounts if running inside docker containers or locally
        if not os.path.exists(dataset_path):
            fallback_path = os.path.join("../dataset-service", dataset_path)
            if os.path.exists(fallback_path):
                dataset_path = fallback_path

        # Insert pending job record
        cur.execute(
            "INSERT INTO training_jobs (user_id, dataset_id, base_model, epochs, learning_rate, batch_size, context_window, embed_dim, layers, heads, dropout, status, progress, logs) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'pending', 0, 'Queued...\n') RETURNING id",
            (x_user_id, req.dataset_id, req.base_model, req.epochs, req.learning_rate, req.batch_size, req.context_window, req.embed_dim, req.layers, req.heads, req.dropout)
        )
        job_id = cur.fetchone()[0]
        conn.commit()

        # Start asynchronous PyTorch training loop
        background_tasks.add_task(
            run_background_training,
            job_id,
            dataset_path,
            req.epochs,
            req.learning_rate,
            req.batch_size,
            req.context_window,
            req.embed_dim,
            req.layers,
            req.heads,
            req.dropout
        )

        return {"message": "Training job started in background", "job_id": job_id}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        conn.close()

@app.get("/ai/train/status/{job_id}")
async def get_job_status(job_id: str, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")

    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT id, status, progress, logs, model_path, history FROM training_jobs WHERE id = %s", (job_id,))
        job = cur.fetchone()
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")

        # Parse history points JSON
        history_data = []
        if job[5]:
            try:
                import json
                # Handle direct dict or json string representation from psycopg2
                if isinstance(job[5], str):
                    history_data = json.loads(job[5])
                else:
                    history_data = job[5]
            except Exception:
                history_data = []

        return {
            "id": job[0],
            "status": job[1],
            "progress": job[2],
            "logs": job[3],
            "model_path": job[4],
            "history": history_data
        }
    finally:
        conn.close()

# 2. Stop Training Endpoint
@app.post("/ai/train/stop/{job_id}")
async def stop_training(job_id: str, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")

    from config import ACTIVE_CANCELLATION_EVENTS
    
    if job_id not in ACTIVE_CANCELLATION_EVENTS:
        # Check if job exists but is already complete
        conn = get_db_connection()
        cur = conn.cursor()
        try:
            cur.execute("SELECT status FROM training_jobs WHERE id = %s", (job_id,))
            res = cur.fetchone()
            if not res:
                raise HTTPException(status_code=404, detail="Job not found")
            status = res[0]
            if status in ["completed", "failed"]:
                return {"message": f"Job is already finished with status '{status}'"}
            
            # If database says running but not in memory list, force update database to failed
            cur.execute("UPDATE training_jobs SET status = 'failed', logs = logs || '\n[STOPPED]: Terminated due to system reset or container reload.\n' WHERE id = %s", (job_id,))
            conn.commit()
            return {"message": "Job marked as failed in database."}
        finally:
            conn.close()

    # Trigger cancellation event in thread loop
    cancel_event = ACTIVE_CANCELLATION_EVENTS[job_id]
    cancel_event.set()
    return {"message": "Cancellation request submitted successfully"}

@app.post("/ai/train/pause/{job_id}")
async def pause_training(job_id: str, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    from config import ACTIVE_PAUSE_EVENTS
    if job_id not in ACTIVE_PAUSE_EVENTS:
        raise HTTPException(status_code=404, detail="Job is not active in memory")
    ACTIVE_PAUSE_EVENTS[job_id].set()
    return {"message": "Job paused successfully"}

@app.post("/ai/train/resume/{job_id}")
async def resume_training(job_id: str, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    from config import ACTIVE_PAUSE_EVENTS
    if job_id not in ACTIVE_PAUSE_EVENTS:
        raise HTTPException(status_code=404, detail="Job is not active in memory")
    ACTIVE_PAUSE_EVENTS[job_id].clear()
    return {"message": "Job resumed successfully"}

# ================= INFERENCE PLAYGROUND =================

@app.post("/ai/generate")
async def generate_text(req: GenerateRequest, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")

    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT model_path, status, layers, heads, embed_dim, context_window FROM training_jobs WHERE id = %s", (req.job_id,))
        job = cur.fetchone()
        if not job:
            raise HTTPException(status_code=404, detail="Training job not found")

        model_path, status, layers, heads, embed_dim, context_window = job
        if status != "completed" or not model_path or not os.path.exists(model_path):
            raise HTTPException(status_code=404, detail="Model not found. Create or import a model first.")

        # Instantiate Transformer model matching save structure
        import torch
        config = ModelConfig(vocab_size=tokenizer.vocab_size)
        model = CharTransformer(
            vocab_size=config.vocab_size,
            n_embd=embed_dim or config.n_embd,
            n_head=heads or config.n_head,
            n_layer=layers or config.n_layer,
            block_size=context_window or config.block_size,
            dropout=config.dropout
        ).to(get_device())
        
        # Load weights
        try:
            model.load_state_dict(torch.load(model_path, map_location=get_device()))
        except Exception:
            raise HTTPException(status_code=404, detail="Model not found. Create or import a model first.")
            
        model.eval()

        # Sanitize and run autoregressive generation
        from utils import sanitize_prompt
        clean_prompt = sanitize_prompt(req.prompt, max_len=config.block_size)
        
        prompt_tensor = tokenizer.text_to_tensor(clean_prompt, device=get_device()).unsqueeze(0) # [1, T]

        generated_indices = model.generate(
            prompt_tensor,
            max_new_tokens=req.length,
            temperature=req.temperature,
            top_k=req.top_k,
            top_p=req.top_p,
            repetition_penalty=req.repetition_penalty
        )

        generated_text = tokenizer.tensor_to_text(generated_indices[0])

        return {"result": generated_text}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        conn.close()

@app.get("/ai/train/active")
async def get_active_job(x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT id FROM training_jobs WHERE user_id = %s AND status IN ('running', 'paused', 'pending') ORDER BY created_at DESC LIMIT 1", (x_user_id,))
        res = cur.fetchone()
        if res:
            return {"active_job_id": res[0]}
        return {"active_job_id": None}
    finally:
        conn.close()

@app.get("/ai/models")
async def list_models(x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")

    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            "SELECT id, base_model, created_at, layers, heads, embed_dim, context_window FROM training_jobs WHERE user_id = %s AND status = 'completed' ORDER BY created_at DESC",
            (x_user_id,)
        )
        jobs = cur.fetchall()
        models = []
        for j in jobs:
            layers, heads, embed_dim, context_window = j[3] or 4, j[4] or 4, j[5] or 64, j[6] or 64
            vocab_size = tokenizer.vocab_size
            params = (vocab_size * embed_dim) + (layers * 12 * (embed_dim ** 2)) + (embed_dim * vocab_size)
            models.append({
                "job_id": j[0], 
                "name": f"{j[1]} - Checkpoint ({j[0][:8]})", 
                "created_at": j[2],
                "layers": layers,
                "heads": heads,
                "embed_dim": embed_dim,
                "context_window": context_window,
                "params": params,
                "status": "completed"
            })
        return models
    finally:
        conn.close()

# 5. Export Model weights file (.pt)
@app.get("/ai/models/{job_id}/export")
async def export_model(job_id: str, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")

    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT model_path, status, base_model FROM training_jobs WHERE id = %s", (job_id,))
        job = cur.fetchone()
        if not job or job[1] != "completed" or not job[0]:
            raise HTTPException(status_code=400, detail="Weights file is not completed or available")

        model_path = job[0]
        base_model = job[2]
        
        # Resolve path fallback inside docker
        if not os.path.exists(model_path):
            fallback = os.path.join("./saved_models", os.path.basename(model_path))
            if os.path.exists(fallback):
                model_path = fallback
            else:
                raise HTTPException(status_code=404, detail="Weights file not found on disk storage")

        from fastapi.responses import FileResponse
        clean_name = base_model.replace(" ", "_").lower()
        export_filename = f"checkpoint_{clean_name}_{job_id[:8]}.pt"
        
        return FileResponse(
            path=model_path,
            filename=export_filename,
            media_type="application/octet-stream"
        )
    finally:
        conn.close()

class CreateModelRequest(BaseModel):
    base_model: str
    embed_dim: int = 64
    layers: int = 4
    heads: int = 4
    context_window: int = 64
    dropout: float = 0.0

@app.post("/ai/models/create")
async def create_model(req: CreateModelRequest, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    
    import torch
    
    model = CharTransformer(
        vocab_size=tokenizer.vocab_size,
        n_embd=req.embed_dim,
        n_head=req.heads,
        n_layer=req.layers,
        block_size=req.context_window,
        dropout=req.dropout
    )
    
    if not os.path.exists("saved_models"):
        os.makedirs("saved_models")
    
    job_uuid = str(uuid.uuid4())
    model_path = os.path.join("saved_models", f"transformer-{job_uuid}.pt")
    torch.save(model.state_dict(), model_path)
    
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            "INSERT INTO training_jobs (id, user_id, base_model, epochs, learning_rate, context_window, embed_dim, layers, heads, dropout, status, progress, model_path) VALUES (%s, %s, %s, 0, 0.0, %s, %s, %s, %s, %s, 'completed', 100, %s) RETURNING id",
            (job_uuid, x_user_id, req.base_model, req.context_window, req.embed_dim, req.layers, req.heads, req.dropout, model_path)
        )
        conn.commit()
        return {"job_id": job_uuid, "message": "Model created successfully"}
    finally:
        conn.close()

@app.delete("/ai/models/{job_id}")
async def delete_model(job_id: str, x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT user_id, model_path FROM training_jobs WHERE id = %s", (job_id,))
        job = cur.fetchone()
        if not job:
            raise HTTPException(status_code=404, detail="Model not found")
            
        if str(job[0]) != x_user_id:
            raise HTTPException(status_code=403, detail="Forbidden")
            
        model_path = job[1]
        cur.execute("DELETE FROM training_jobs WHERE id = %s", (job_id,))
        conn.commit()
        
        if model_path and os.path.exists(model_path):
            os.remove(model_path)
            
        return {"message": "Model deleted successfully"}
    finally:
        conn.close()

@app.post("/ai/models/import")
async def import_model(
    file: UploadFile = File(...),
    base_model: str = Form(...),
    embed_dim: int = Form(64),
    layers: int = Form(4),
    heads: int = Form(4),
    context_window: int = Form(64),
    dropout: float = Form(0.0),
    x_user_id: Optional[str] = Header(None)
):
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
        
    if not file.filename.endswith('.pt'):
        raise HTTPException(status_code=400, detail="Only .pt files are supported")
        
    if not os.path.exists("saved_models"):
        os.makedirs("saved_models")
        
    job_uuid = str(uuid.uuid4())
    model_path = os.path.join("saved_models", f"transformer-{job_uuid}.pt")
    
    contents = await file.read()
    with open(model_path, "wb") as f:
        f.write(contents)
        
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            "INSERT INTO training_jobs (id, user_id, base_model, epochs, learning_rate, context_window, embed_dim, layers, heads, dropout, status, progress, model_path) VALUES (%s, %s, %s, 0, 0.0, %s, %s, %s, %s, %s, 'completed', 100, %s) RETURNING id",
            (job_uuid, x_user_id, base_model, context_window, embed_dim, layers, heads, dropout, model_path)
        )
        conn.commit()
        return {"job_id": job_uuid, "message": "Model imported successfully"}
    finally:
        conn.close()
