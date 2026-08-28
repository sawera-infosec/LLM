-- Database Schema Initialization

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index for fast authentication lookup
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 2. Datasets Table
CREATE TABLE IF NOT EXISTS datasets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    file_path VARCHAR(512) NOT NULL,
    format VARCHAR(10) NOT NULL,
    size_bytes BIGINT NOT NULL,
    vocab_size INT DEFAULT 0,
    token_count BIGINT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index for fast user datasets listing
CREATE INDEX IF NOT EXISTS idx_datasets_user_id ON datasets(user_id);

-- 3. Training Jobs Table
CREATE TABLE IF NOT EXISTS training_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    dataset_id UUID REFERENCES datasets(id) ON DELETE SET NULL,
    base_model VARCHAR(100) NOT NULL,
    epochs INT NOT NULL,
    learning_rate NUMERIC(6,5) NOT NULL,
    batch_size INT DEFAULT 8,
    context_window INT DEFAULT 64,
    embed_dim INT DEFAULT 64,
    layers INT DEFAULT 4,
    heads INT DEFAULT 4,
    dropout NUMERIC(3,2) DEFAULT 0.0,
    status VARCHAR(50) DEFAULT 'pending',
    progress INT DEFAULT 0,
    logs TEXT DEFAULT '',
    model_path VARCHAR(512),
    history JSONB DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Index for tracking active/pending jobs
CREATE INDEX IF NOT EXISTS idx_training_jobs_status ON training_jobs(status);
CREATE INDEX IF NOT EXISTS idx_training_jobs_user_id ON training_jobs(user_id);
