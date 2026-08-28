import time
import math
import logging
import torch
import torch.nn as nn
from typing import Dict, Any

def count_parameters(model: nn.Module) -> int:
    """Returns the total number of trainable weights inside a PyTorch model"""
    return sum(p.numel() for p in model.parameters() if p.requires_grad)

def format_duration(seconds: float) -> str:
    """Formats numeric seconds into human readable MM:SS or HH:MM:SS"""
    minutes, sec = divmod(int(seconds), 60)
    hours, minutes = divmod(minutes, 60)
    if hours > 0:
        return f"{hours:d}h {minutes:02d}m {sec:02d}s"
    return f"{minutes:02d}m {sec:02d}s"

def validate_text_data(text: str, min_length: int = 100) -> Dict[str, Any]:
    """Validates if dataset corpus satisfies minimal size requirements"""
    length = len(text)
    is_valid = length >= min_length
    return {
        "is_valid": is_valid,
        "length": length,
        "message": "Valid dataset sequence length" if is_valid else f"Dataset text too small. Requires at least {min_length} chars, got {length}."
    }

def sanitize_prompt(prompt: str, max_len: int = 128) -> str:
    """Sanitizes and truncates inference prompt prime texts"""
    if not prompt:
        return " "
    # Truncate if exceeds bounds
    if len(prompt) > max_len:
        prompt = prompt[-max_len:]
    return prompt

def compute_perplexity(loss_val: float) -> float:
    """Calculates model perplexity exponent score based on Cross Entropy Loss"""
    try:
        return math.exp(loss_val)
    except OverflowError:
        return float('inf')

def generate_job_summary(job_id: str, epochs: int, lr: float, duration_secs: float, final_loss: float, final_acc: float) -> str:
    """Builds a formatted summary string of the training run logs"""
    duration_str = format_duration(duration_secs)
    perplexity = compute_perplexity(final_loss)
    
    summary = "\n" + "="*50 + "\n"
    summary += f"           TRAINING JOB SUMMARY (ID: {job_id[:8]})\n"
    summary += "="*50 + "\n"
    summary += f"Total Epochs Run   : {epochs}\n"
    summary += f"Learning Rate      : {lr}\n"
    summary += f"Elapsed Duration   : {duration_str}\n"
    summary += f"Final Loss Score   : {final_loss:.4f}\n"
    summary += f"Final Perplexity   : {perplexity:.4f}\n"
    summary += f"Final Validation Acc: {final_acc:.2f}%\n"
    summary += "="*50 + "\n"
    return summary

def setup_logger(name: str) -> logging.Logger:
    """Builds, configures and returns an application logger"""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter('%(asctime)s - %(name)s - %(levelname)s - %(message)s')
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
    return logger
