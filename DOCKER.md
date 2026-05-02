# Docker Setup Guide for ShareCode

## Overview

This project is dockerized with the following setup:

- **FastAPI App**: Main application server (Docker container) running on port 8000
- **PostgreSQL**: Database server running on your **local machine** on port 5432
- **Redis**: Cache and session store (Docker container) on port 6379

## Prerequisites

- Docker (version 20.10 or higher)
- Docker Compose (version 1.29 or higher)
- PostgreSQL running on your local machine (or accessible at your configured POSTGRES_SERVER)

## Quick Start

### Option 1: Using Helper Scripts (Recommended)

```bash
# Make scripts executable
chmod +x docker-start.sh docker-stop.sh

# Start all services
./docker-start.sh

# Stop all services
./docker-stop.sh
```

### Option 2: Using Docker Compose Directly

```bash
# Start services in detached mode
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down -v  # -v removes volumes
```

## Configuration

### Environment Variables

The project uses `.env.docker` as a template. When you run `docker-start.sh`, it automatically creates a `.env` file.

To customize settings, edit `.env` before starting:

# Database Configuration (Local PostgreSQL)
POSTGRES_USER=sharecode_user
POSTGRES_PASSWORD=sharecode_password
POSTGRES_SERVER=localhost        # Your local machine
POSTGRES_PORT=5432
POSTGRES_DATABASE=sharecode_db

REDIS_HOST=redis                 # Docker container hostname
REDIS_PORT=6379
REDIS_PASSWORD=

ENVIRONMENT=development
APP_PORT=8000
```

**Important**: Make sure your local PostgreSQL server is running and accessible before starting the Docker containers._PORT=8000
```

## Common Commands

### View Logs
```bash
# View all logs
docker-compose logs

# View logs for specific service
docker-compose logs app
docker-compose logs postgres
docker-compose logs redis

# Follow logs in real-time
docker-compose logs -f app
```

### Run Migrations
```bash
# Run pending migrations
docker-compose exec app alembic upgrade head

# Create a new migration
docker-compose exec app alembic revision --autogenerate -m "Migration description"

# View migration history
docker-compose exec app alembic history
```
 (Local Machine)
```bash
# Connect to your local database
psql -U sharecode_user -d sharecode_db

# Or using psql directly
psql -h localhost
```bash
# Connect to database
docker-compose exec postgres psql -U sharecode_user -d sharecode_db

# List tables
\dt

# Exit
\q
```

#### Redis CLI
```bash
# Connect to Redis
docker-compose exec redis redis-cli

# Test connection
ping

# List keys
keys *

# Exit
exit
```

#### API
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc
- API Base: http://localhost:8000

### Container Management

```bash
# Stop containers (keeps volumes)
docker-compose stop

# Start stopped containers
docker-compose start

# Rebuild images
docker-compose build

# Rebuild and start
docker-compose up -d --build

# Remove everything (containers, volumes, networks)
docker-compose down -v

# View running containers
docker-compose ps

# Execute command in container
docker-compose exec app python -c "import sys; print(sys.version)"
```
Ensure PostgreSQL is running** on your local machine:
   ```bash
   # Check if PostgreSQL is running
   pg_isready -h localhost
   ```

2. **Install dependencies locally** (if needed):
   ```bash
   pip install -e .
   ```

3. **Start Docker containers**:
   ```bash
   ./docker-start.sh
   ```

4. **Run migrations** (using local PostgreSQL):
   ```bash
   docker-compose exec app alembic upgrade head
   ```

5. **Access the application**:
   - Open http://localhost:8000/docs in your browser

6. **Code changes**:
   - The app service has volume mounting, so changes are reflected immediately with --reload

7. **Code changes**:
   - The app service has volume mounting, so changes are reflected immediately with --reload

6. **Stop services**:
   ```bash
   ./docker-stop.sh
   ```

## Using Redis in Your Application

Redis is now available in your containers. To use it:

```python
import redis
import os

# For Docker environment
redis_host = os.getenv("REDIS_HOST", "redis")
redis_port = int(os.getenv("REDIS_PORT", 6379))
redis_password = os.getenv("REDIS_PASSWORD")

# Connect to Redis
redis_client = redis.Redis(
    host=redis_host,
    port=redis_port,
    password=redis_password or None,
    decode_responses=True
)

# Or use async Redis
import aioredis

redis = await aioredis.from_url(
    f"redis://:{redis_password}@{redis_host}:{redis_port}" if redis_password 
    else f"redis://{redis_host}:{redis_port}"
)
```

## Troubleshooting

### Port Already in Use
```bash
# Find process using port 8000
lsof -i :8000

# Find process using port 5432
lsof -i :5432

# Find process using port 6379
lsof -i :6379

# Kill process
kill -9 <PID>
```

### Container Won't Start
```bash
# Check logs
docker-compose logs app

# Rebuild containers
docker-compose build --no-cache
docker-compose up -dlocalhost -U sharecode_user

# Test Redis connection
docker-compose exec redis redis-cli ping

# If PostgreSQL connection fails:
# 1. Verify PostgreSQL is running on your local machine
# 2. Check POSTGRES_SERVER in .env (should be localhost or your IP)
# 3. Verify credentials in .env match your local PostgreSQL setup
```bash
# Test PostgreSQL connection from app container
docker-compose exec app pg_isready -h postgres -U sharecode_user

# Test Redis connection
docker-compose exec redis redis-cli ping
```

### Permission Denied on Scripts
```bash
chmod +x docker-start.sh docker-stop.sh
```

## Production Considerations

For production deployment:

1. **Update .env values** - Use strong passwords
2. **Set ENVIRONMENT=production** in .env
3. **Use environment-specific docker-compose** - Create `docker-compose.prod.yml`
4. **Add reverse proxy** - Use Nginx for HTTPS and load balancing
5. **Persistent volumes** - Ensure database and Redis volumes are backed up
6. **Resource limits** - Add memory and CPU limits to services
7. **Health checks** - Already implemented in docker-compose.yml
8. **Logging** - Consider ELK stack or similar for centralized logging

## Useful Links

- [Docker Documentation](https://docs.docker.com/)
- [Docker Compose Documentation](https://docs.docker.com/compose/)
- [FastAPI Docker Documentation](https://fastapi.tiangolo.com/deployment/docker/)
- [PostgreSQL Docker Image](https://hub.docker.com/_/postgres)
- [Redis Docker Image](https://hub.docker.com/_/redis)
