import sys
import os
import shutil
import time
import torch
import psutil
from fastapi import APIRouter

router = APIRouter()

START_TIME = time.time()

@router.get("/ai/health")
async def health_check():
    """Simple health check endpoint returning uptime and CUDA statuses"""
    uptime = time.time() - START_TIME
    cuda_avail = torch.cuda.is_available()
    
    return {
        "status": "healthy",
        "uptime_seconds": round(uptime, 2),
        "torch_version": torch.__version__,
        "cuda_available": cuda_avail,
        "device_name": torch.cuda.get_device_name(0) if cuda_avail else "CPU"
    }

@router.get("/ai/diagnostics")
async def diagnostics():
    """Returns detailed diagnostics about execution machine and resource loads"""
    cuda_avail = torch.cuda.is_available()
    saved_models_dir = "./saved_models"
    
    # Calculate disk usage
    total_disk, used_disk, free_disk = shutil.disk_usage(saved_models_dir) if os.path.exists(saved_models_dir) else shutil.disk_usage(".")
    
    # Compute GPU stats
    gpu_mem_allocated = 0
    gpu_mem_reserved = 0
    if cuda_avail:
        gpu_mem_allocated = torch.cuda.memory_allocated(0) / (1024 ** 3) # in GB
        gpu_mem_reserved = torch.cuda.memory_reserved(0) / (1024 ** 3) # in GB

    return {
        "python_version": sys.version,
        "torch_version": torch.__version__,
        "cpu_count": psutil.cpu_count(),
        "cpu_percent": psutil.cpu_percent(interval=None),
        "ram_gb": round(psutil.virtual_memory().total / (1024 ** 3), 2),
        "ram_used_gb": round(psutil.virtual_memory().used / (1024 ** 3), 2),
        "disk_free_gb": round(free_disk / (1024 ** 3), 2),
        "gpu": {
            "available": cuda_avail,
            "device_name": torch.cuda.get_device_name(0) if cuda_avail else None,
            "allocated_vram_gb": round(gpu_mem_allocated, 3),
            "reserved_vram_gb": round(gpu_mem_reserved, 3)
        }
    }
