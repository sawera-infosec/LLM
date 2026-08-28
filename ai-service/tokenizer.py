import string
from typing import List, Dict, Any
import torch

class CharTokenizer:
    """
    Dedicated character-level tokenizer for the Transformer model.
    Maps characters in string.printable to indices and vice versa.
    """
    def __init__(self):
        self.chars = string.printable
        self.char_map = {ch: i for i, ch in enumerate(self.chars)}
        self.vocab_size = len(self.chars)

    def encode(self, text: str) -> List[int]:
        """Converts raw input string into token IDs"""
        return [self.char_map.get(c, 0) for c in text]

    def decode(self, tokens: List[int]) -> str:
        """Converts token list back to text string"""
        return "".join([self.chars[t] for t in tokens if 0 <= t < self.vocab_size])

    def text_to_tensor(self, text: str, device: str = "cpu") -> torch.Tensor:
        """Helper to tokenize directly into PyTorch LongTensor"""
        tokens = self.encode(text)
        return torch.tensor(tokens, dtype=torch.long, device=device)

    def tensor_to_text(self, tensor: torch.Tensor) -> str:
        """Helper to convert a PyTorch 1D LongTensor back to text"""
        tokens = tensor.tolist()
        return self.decode(tokens)

    def get_batch(self, data_tensor: torch.Tensor, batch_size: int = 8, block_size: int = 64):
        """Generates input (x) and target (y) token sequence matrices for training"""
        ix = torch.randint(len(data_tensor) - block_size, (batch_size,))
        x = torch.stack([data_tensor[i:i+block_size] for i in ix])
        y = torch.stack([data_tensor[i+1:i+block_size+1] for i in ix])
        return x, y

    def tokenize_with_stats(self, text: str) -> Dict[str, Any]:
        """Runs tokenization and returns stats for the Tokenizer Lab UI"""
        tokens = self.encode(text)
        unique_tokens = len(set(tokens))
        
        # Calculate coverage (how many characters map correctly without fallback)
        unrecognized = sum(1 for c in text if c not in self.char_map)
        coverage_percent = 100.0 if len(text) == 0 else ((len(text) - unrecognized) / len(text)) * 100.0
        
        return {
            "tokens": tokens,
            "char_count": len(text),
            "token_count": len(tokens),
            "unique_tokens": unique_tokens,
            "coverage_percent": round(coverage_percent, 2)
        }
