import os
from dataclasses import dataclass
import torch
import logging

@dataclass
class ModelConfig:
    vocab_size: int = 100  # N_CHARACTERS (len(string.printable))
    n_embd: int = 64
    n_head: int = 2
    n_layer: int = 2
    block_size: int = 64
    dropout: float = 0.1
    batch_size: int = 8
    steps_per_epoch: int = 15

# Database Connection URI
DB_URI = os.getenv("DB_URI", "postgresql://postgres:password123@localhost:5432/mini_llm_studio")

# Saved Models Directory
SAVED_MODELS_DIR = os.getenv("SAVED_MODELS_DIR", "./saved_models")

# Default Hyperparameters for new jobs
DEFAULT_EPOCHS = 50
DEFAULT_LEARNING_RATE = 0.002

# Dictionary mapping active job IDs (string) to threading.Event objects for cancellation
ACTIVE_CANCELLATION_EVENTS = {}
ACTIVE_PAUSE_EVENTS = {}

def get_device() -> torch.device:
    """Detects and returns the best available computing device (CUDA GPU or CPU)"""
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")

def setup_logging():
    """Sets up standard application-wide logging formats"""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S"
    )
