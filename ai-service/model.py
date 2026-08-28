import torch
import torch.nn as nn
import torch.nn.functional as F
import string
import math

# Character vocabulary configuration
ALL_CHARACTERS = string.printable
N_CHARACTERS = len(ALL_CHARACTERS)

# Mapping helpers
def char_to_index(char):
    try:
        return ALL_CHARACTERS.index(char)
    except ValueError:
        return 0 # Fallback for unrecognized chars

def text_to_tensor(text):
    tensor = torch.zeros(len(text)).long()
    for c in range(len(text)):
        tensor[c] = char_to_index(text[c])
    return tensor

def tensor_to_text(tensor):
    return "".join([ALL_CHARACTERS[idx.item()] for idx in tensor])

# ================= TRANSFORMER COMPONENTS =================

class Head(nn.Module):
    """ One head of causal self-attention """
    def __init__(self, head_size, n_embd, block_size, dropout=0.1):
        super().__init__()
        self.key = nn.Linear(n_embd, head_size, bias=False)
        self.query = nn.Linear(n_embd, head_size, bias=False)
        self.value = nn.Linear(n_embd, head_size, bias=False)
        # Register causal mask buffer
        self.register_buffer('tril', torch.tril(torch.ones(block_size, block_size)))
        self.dropout = nn.Dropout(dropout)

    def forward(self, x):
        B, T, C = x.shape
        k = self.key(x)   # [B, T, head_size]
        q = self.query(x) # [B, T, head_size]
        
        # Compute attention affinities (Scaled Dot-Product)
        wei = q @ k.transpose(-2, -1) * (C**-0.5) # [B, T, head_size] @ [B, head_size, T] -> [B, T, T]
        # Mask out future tokens (causal mask)
        wei = wei.masked_fill(self.tril[:T, :T] == 0, float('-inf'))
        wei = F.softmax(wei, dim=-1)
        wei = self.dropout(wei)
        
        # Weighted aggregation
        v = self.value(x) # [B, T, head_size]
        out = wei @ v    # [B, T, T] @ [B, T, head_size] -> [B, T, head_size]
        return out

class MultiHeadAttention(nn.Module):
    """ Multiple heads of self-attention in parallel """
    def __init__(self, num_heads, head_size, n_embd, block_size, dropout=0.1):
        super().__init__()
        self.heads = nn.ModuleList([Head(head_size, n_embd, block_size, dropout) for _ in range(num_heads)])
        self.proj = nn.Linear(n_embd, n_embd)
        self.dropout = nn.Dropout(dropout)

    def forward(self, x):
        # Concatenate heads output along channel dimension
        out = torch.cat([h(x) for h in self.heads], dim=-1)
        out = self.proj(out)
        out = self.dropout(out)
        return out

class FeedForward(nn.Module):
    """ Simple linear layer followed by non-linearity """
    def __init__(self, n_embd, dropout=0.1):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(n_embd, 4 * n_embd),
            nn.GELU(),
            nn.Linear(4 * n_embd, n_embd),
            nn.Dropout(dropout),
        )

    def forward(self, x):
        return self.net(x)

class Block(nn.Module):
    """ Transformer block: communicates, then computes """
    def __init__(self, n_embd, n_head, block_size, dropout=0.1):
        super().__init__()
        head_size = n_embd // n_head
        self.sa = MultiHeadAttention(n_head, head_size, n_embd, block_size, dropout)
        self.ffwd = FeedForward(n_embd, dropout)
        self.ln1 = nn.LayerNorm(n_embd)
        self.ln2 = nn.LayerNorm(n_embd)

    def forward(self, x):
        # Pre-LN setup with residual connections
        x = x + self.sa(self.ln1(x))
        x = x + self.ffwd(self.ln2(x))
        return x

# ================= CORE MODEL =================

class CharTransformer(nn.Module):
    """ GPT-style character-level decoder model """
    def __init__(self, vocab_size=N_CHARACTERS, n_embd=128, n_head=4, n_layer=3, block_size=64, dropout=0.1):
        super().__init__()
        self.block_size = block_size
        
        # Embeddings
        self.token_embedding_table = nn.Embedding(vocab_size, n_embd)
        self.position_embedding_table = nn.Embedding(block_size, n_embd)
        
        # Transformer Blocks Stack
        self.blocks = nn.Sequential(*[
            Block(n_embd, n_head, block_size, dropout) for _ in range(n_layer)
        ])
        self.ln_f = nn.LayerNorm(n_embd)
        self.lm_head = nn.Linear(n_embd, vocab_size)

    def forward(self, idx, targets=None):
        B, T = idx.shape

        # idx and targets are both [B, T] tensors
        tok_emb = self.token_embedding_table(idx) # [B, T, n_embd]
        pos_emb = self.position_embedding_table(torch.arange(T, device=idx.device)) # [T, n_embd]
        x = tok_emb + pos_emb # [B, T, n_embd]
        x = self.blocks(x)    # [B, T, n_embd]
        x = self.ln_f(x)      # [B, T, n_embd]
        logits = self.lm_head(x) # [B, T, vocab_size]

        loss = None
        if targets is not None:
            B, T, C = logits.shape
            logits_flat = logits.view(B*T, C)
            targets_flat = targets.view(B*T)
            loss = F.cross_entropy(logits_flat, targets_flat)

        return logits, loss

    def generate(self, idx, max_new_tokens, temperature=1.0, top_k=None, top_p=None, repetition_penalty=1.0):
        """
        Autoregressive generation sampling from the model with advanced decoding.
        idx is [1, T] array of current token context.
        """
        for _ in range(max_new_tokens):
            # Crop current context to fit block size
            idx_cond = idx[:, -self.block_size:]
            
            # Predict
            logits, _ = self(idx_cond)
            # Focus only on the last time step prediction
            logits = logits[:, -1, :] # [1, vocab_size]
            
            # Apply repetition penalty
            if repetition_penalty != 1.0:
                unique_tokens = torch.unique(idx[0])
                token_logits = logits[0, unique_tokens]
                penalized_logits = torch.where(
                    token_logits > 0,
                    token_logits / repetition_penalty,
                    token_logits * repetition_penalty
                )
                logits[0, unique_tokens] = penalized_logits

            # Apply temperature
            if temperature != 1.0:
                logits = logits / temperature
            
            # Apply top_k
            if top_k is not None and top_k > 0:
                v, _ = torch.topk(logits, min(top_k, logits.size(-1)))
                logits[logits < v[:, [-1]]] = -float('Inf')
                
            # Apply top_p (nucleus sampling)
            if top_p is not None and top_p < 1.0:
                sorted_logits, sorted_indices = torch.sort(logits, descending=True)
                cumulative_probs = torch.cumsum(F.softmax(sorted_logits, dim=-1), dim=-1)
                
                # Remove tokens with cumulative probability above the threshold
                sorted_indices_to_remove = cumulative_probs > top_p
                # Shift the indices to the right to keep also the first token above the threshold
                sorted_indices_to_remove[..., 1:] = sorted_indices_to_remove[..., :-1].clone()
                sorted_indices_to_remove[..., 0] = 0
                
                indices_to_remove = sorted_indices_to_remove.scatter(1, sorted_indices, sorted_indices_to_remove)
                logits[indices_to_remove] = -float('Inf')

            probs = F.softmax(logits, dim=-1)
            # Sample from probability distribution
            idx_next = torch.multinomial(probs, num_samples=1) # [1, 1]
            
            # Concatenate to context
            idx = torch.cat((idx, idx_next), dim=1) # [1, T+1]
            
        return idx

