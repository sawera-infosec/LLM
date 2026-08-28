# LLM Studio Enterprise Platform

An enterprise-grade, end-to-end AI SaaS platform featuring a deep-dark glassmorphism UI, interactive 3D volumetric AI cores, and distributed PyTorch training architecture.

## Quick Start (Recommended)

You do not need to install Node.js, Python, or PostgreSQL manually. Everything is completely automated.

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/).
2. Double-click the **`start.bat`** file (Windows) or run `./start.sh` (Mac/Linux).
3. Open your browser and navigate to: **[http://localhost:3000](http://localhost:3000)**

*The automated startup sequence will provision the database, establish internal networks, run health checks, and start all microservices in the correct order.*

---

## Local Development Mode (Advanced)

If you want to run the microservices locally for active development (without Docker):

1. Install Node.js (v18+) and Python (v3.10+).
2. Install PostgreSQL and create a database named `mini_llm_studio`.
3. In the root directory, run:
   ```bash
   npm install
   npm run dev-all
   ```

*This single command will concurrently launch the API Gateway, Auth Service, Dataset Service, AI Engine, and the React UI frontend.*
