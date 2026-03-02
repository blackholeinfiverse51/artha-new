# ARTHA Deployment Guide

**Purpose:** Complete deployment instructions for all environments  
**Owner:** DevOps Team (Vinayak Tiwari, Akash)  
**Critical:** Follow exactly to ensure system stability

---

## 🎯 DEPLOYMENT OVERVIEW

ARTHA supports three deployment modes:
1. **Local Development** - Hot reload, debugging
2. **Staging/Testing** - Production-like environment
3. **Production** - Live system with monitoring

---

## 💻 LOCAL DEVELOPMENT DEPLOYMENT

### Prerequisites

```bash
✓ Node.js 18+ installed
✓ Docker Desktop installed and running
✓ Git installed
✓ 8GB RAM minimum
✓ 20GB disk space
```

### Step-by-Step Setup

**1. Clone Repository**
```bash
git clone https://github.com/your-org/artha.git
cd artha
```

**2. Backend Setup**
```bash
cd backend

# Copy environment template
cp .env.example .env

# Edit .env file
nano .env
```

**Required Environment Variables:**
```bash
NODE_ENV=development
PORT=5000

# MongoDB (local or Atlas)
MONGODB_URI=mongodb://localhost:27017/artha

# Redis (optional for dev)
REDIS_URL=redis://localhost:6379

# Security (generate strong secrets)
JWT_SECRET=dev_jwt_secret_change_in_production
HMAC_SECRET=dev_hmac_secret_never_change_after_entries
JWT_EXPIRE=15m
REFRESH_TOKEN_EXPIRE=7d

# Admin credentials
ADMIN_EMAIL=admin@artha.local
ADMIN_PASSWORD=Admin@123456

# CORS
CORS_ORIGIN=http://localhost:5173
```

**3. Frontend Setup**
```bash
cd ../frontend

# Copy environment template
cp .env.example .env

# Edit .env file
nano .env
```

**Required Environment Variables:**
```bash
VITE_API_URL=http://localhost:5000/api/v1
```

**4. Install Dependencies**
```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

**5. Start MongoDB (Docker)**
```bash
# Start MongoDB as replica set (required for transactions)
docker run -d \
  --name mongo-artha \
  -p 27017:27017 \
  -v mongo-data:/data/db \
  mongo:7 --replSet rs0

# Initialize replica set
docker exec -it mongo-artha mongosh --eval "rs.initiate()"

# Verify replica set
docker exec -it mongo-artha mongosh --eval "rs.status()"
```

**6. Start Redis (Optional)**
```bash
docker run -d \
  --name redis-artha \
  -p 6379:6379 \
  redis:7
```

**7. Seed Database**
```bash
cd backend

# Seed chart of accounts and sample data
node scripts/seed.js

# Seed TDS entries
node scripts/seed-tds.js

# Create indexes
node scripts/create-indexes.js
```

**8. Verify Setup**
```bash
# Verify integrity
node scripts/verify-integrity.js

# Expected output:
# ✓ All integrations working correctly
# ✓ Integrity: PASS
```

**9. Start Development Servers**

**Option A: Docker Compose (Recommended)**
```bash
# From project root
docker-compose -f docker-compose.dev.yml up -d

# View logs
docker-compose logs -f
```

**Option B: Manual Start**
```bash
# Terminal 1: Backend
cd backend
npm run dev

# Terminal 2: Frontend
cd frontend
npm run dev
```

**10. Access Application**
```
Frontend:  http://localhost:5173
Backend:   http://localhost:5000
API Docs:  http://localhost:5000/api/v1
Health:    http://localhost:5000/health
```

**11. Login Credentials**
```
Admin:
  Email: admin@artha.local
  Password: Admin@123456

Accountant:
  Email: accountant@artha.local
  Password: Accountant@123456

Viewer:
  Email: viewer@artha.local
  Password: Viewer@123456
```

---

## 🧪 STAGING DEPLOYMENT

### Prerequisites

```bash
✓ Ubuntu 20.04+ server
✓ Docker & Docker Compose installed
✓ Domain name configured
✓ SSL certificate (Let's Encrypt)
✓ MongoDB Atlas account (or self-hosted replica set)
✓ Redis instance (ElastiCache or self-hosted)
```

### Server Setup

**1. Install Docker**
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Verify
docker --version
docker-compose --version
```

**2. Clone Repository**
```bash
cd /opt
sudo git clone https://github.com/your-org/artha.git
cd artha
```

**3. Configure Environment**
```bash
# Backend
cd backend
sudo cp .env.example .env
sudo nano .env
```

**Staging Environment Variables:**
```bash
NODE_ENV=staging
PORT=5000

# MongoDB Atlas
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/artha-staging?retryWrites=true&w=majority

# Redis
REDIS_URL=redis://staging-redis:6379

# Security (STRONG SECRETS)
JWT_SECRET=<generate-with-openssl-rand-base64-32>
HMAC_SECRET=<generate-with-openssl-rand-base64-32>
JWT_EXPIRE=15m
REFRESH_TOKEN_EXPIRE=7d

# Admin
ADMIN_EMAIL=admin@yourdomain.com
ADMIN_PASSWORD=<strong-password>

# CORS
CORS_ORIGIN=https://staging.yourdomain.com
```

**4. Build and Deploy**
```bash
# Build images
sudo docker-compose -f docker-compose.prod.yml build

# Start services
sudo docker-compose -f docker-compose.prod.yml up -d

# Check status
sudo docker-compose ps
```

**5. Setup Nginx Reverse Proxy**
```bash
sudo apt install nginx -y

# Create config
sudo nano /etc/nginx/sites-available/artha-staging
```

**Nginx Configuration:**
```nginx
server {
    listen 80;
    server_name staging.yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name staging.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/staging.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/staging.yourdomain.com/privkey.pem;

    # Frontend
    location / {
        proxy_pass http://localhost:5173;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Host $host;
    }
}
```

**6. Enable Site**
```bash
sudo ln -s /etc/nginx/sites-available/artha-staging /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

**7. Setup SSL (Let's Encrypt)**
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d staging.yourdomain.com
```

**8. Seed Database**
```bash
cd /opt/artha/backend
sudo docker-compose exec backend node scripts/seed.js
sudo docker-compose exec backend node scripts/verify-integrity.js
```

---

## 🚀 PRODUCTION DEPLOYMENT

### Prerequisites

```bash
✓ Production server (4GB RAM, 40GB disk minimum)
✓ MongoDB Atlas (M10+ cluster with replica set)
✓ Redis (ElastiCache or managed Redis)
✓ Domain name with DNS configured
✓ SSL certificate
✓ Backup strategy in place
✓ Monitoring tools configured
```

### Production Checklist

**Pre-Deployment:**
- [ ] Backup existing database
- [ ] Test deployment in staging
- [ ] Review environment variables
- [ ] Verify SSL certificates
- [ ] Check disk space (>50% free)
- [ ] Notify users of maintenance window

### Deployment Steps

**1. Server Preparation**
```bash
# Create deployment user
sudo adduser artha
sudo usermod -aG docker artha
sudo su - artha

# Clone repository
cd /opt
git clone https://github.com/your-org/artha.git
cd artha
```

**2. Environment Configuration**
```bash
cd backend
cp .env.example .env
nano .env
```

**Production Environment Variables:**
```bash
NODE_ENV=production
PORT=5000

# MongoDB Atlas (Production Cluster)
MONGODB_URI=mongodb+srv://prod_user:strong_pass@prod-cluster.mongodb.net/artha?retryWrites=true&w=majority

# Redis (ElastiCache or managed)
REDIS_URL=redis://prod-redis.cache.amazonaws.com:6379

# Security (CRITICAL: Strong secrets, never change HMAC_SECRET)
JWT_SECRET=<64-char-random-string>
HMAC_SECRET=<64-char-random-string-NEVER-CHANGE>
JWT_EXPIRE=15m
REFRESH_TOKEN_EXPIRE=7d

# Admin
ADMIN_EMAIL=admin@yourdomain.com
ADMIN_PASSWORD=<very-strong-password>

# CORS
CORS_ORIGIN=https://app.yourdomain.com

# Monitoring
LOG_LEVEL=info
```

**3. Build Production Images**
```bash
# Build with production Dockerfile
docker-compose -f docker-compose.prod.yml build --no-cache

# Tag images
docker tag artha-backend:latest artha-backend:v0.1
docker tag artha-frontend:latest artha-frontend:v0.1
```

**4. Deploy Services**
```bash
# Start services
docker-compose -f docker-compose.prod.yml up -d

# Verify health
curl http://localhost:5000/health
curl http://localhost:5000/health/detailed
```

**5. Database Initialization**
```bash
# Seed only if fresh deployment
docker-compose exec backend node scripts/seed.js

# Create indexes
docker-compose exec backend node scripts/create-indexes.js

# Verify integrity
docker-compose exec backend node scripts/verify-integrity.js
```

**6. Setup Production Nginx**
```nginx
# /etc/nginx/sites-available/artha-production

upstream backend {
    server localhost:5000;
    keepalive 64;
}

upstream frontend {
    server localhost:5173;
    keepalive 64;
}

# Rate limiting
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=100r/m;
limit_req_zone $binary_remote_addr zone=auth_limit:10m rate=10r/m;

server {
    listen 80;
    server_name app.yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name app.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/app.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.yourdomain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000" always;

    # Frontend
    location / {
        proxy_pass http://frontend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Backend API with rate limiting
    location /api {
        limit_req zone=api_limit burst=20 nodelay;
        
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Host $host;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Auth endpoints with stricter rate limiting
    location /api/v1/auth {
        limit_req zone=auth_limit burst=5 nodelay;
        
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Host $host;
    }

    # Health check (no rate limit)
    location /health {
        proxy_pass http://backend;
        access_log off;
    }
}
```

**7. Enable and Test**
```bash
sudo ln -s /etc/nginx/sites-available/artha-production /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx

# Test endpoints
curl https://app.yourdomain.com/health
curl https://app.yourdomain.com/api/v1/auth/test
```

**8. Setup Automated Backups**
```bash
# Create backup script
sudo nano /opt/artha/backup-cron.sh
```

**Backup Script:**
```bash
#!/bin/bash
cd /opt/artha/backend
docker-compose exec -T backend node scripts/backup-database.js

# Upload to S3 (optional)
aws s3 cp backups/ s3://artha-backups/$(date +%Y-%m-%d)/ --recursive

# Keep last 30 days locally
find backups/ -name "*.gz" -mtime +30 -delete
```

**Setup Cron:**
```bash
sudo chmod +x /opt/artha/backup-cron.sh
crontab -e

# Add daily backup at 2 AM
0 2 * * * /opt/artha/backup-cron.sh >> /var/log/artha-backup.log 2>&1
```

**9. Setup Monitoring**
```bash
# Install monitoring agent (example: Prometheus)
docker run -d \
  --name prometheus \
  -p 9090:9090 \
  -v /opt/artha/monitoring/prometheus.yml:/etc/prometheus/prometheus.yml \
  prom/prometheus
```

**10. Post-Deployment Verification**
```bash
# Health checks
curl https://app.yourdomain.com/health
curl https://app.yourdomain.com/health/detailed

# Verify ledger integrity
docker-compose exec backend node scripts/verify-integrity.js

# Test login
curl -X POST https://app.yourdomain.com/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@yourdomain.com","password":"your-password"}'

# Check logs
docker-compose logs -f --tail=100
```

---

## 🔄 DEPLOYMENT UPDATES

### Zero-Downtime Update

**1. Pull Latest Code**
```bash
cd /opt/artha
git pull origin main
```

**2. Build New Images**
```bash
docker-compose -f docker-compose.prod.yml build
```

**3. Rolling Update**
```bash
# Scale up new version
docker-compose -f docker-compose.prod.yml up -d --scale backend=2

# Wait for health check
sleep 30
curl http://localhost:5000/health

# Scale down old version
docker-compose -f docker-compose.prod.yml up -d --scale backend=1

# Remove old containers
docker-compose -f docker-compose.prod.yml up -d --remove-orphans
```

### Rollback Procedure

**1. Identify Last Good Version**
```bash
docker images | grep artha-backend
```

**2. Rollback**
```bash
# Stop current version
docker-compose -f docker-compose.prod.yml down

# Start previous version
docker-compose -f docker-compose.prod.yml up -d artha-backend:v0.0.9

# Verify
curl http://localhost:5000/health
```

**3. Restore Database (if needed)**
```bash
# Stop application
docker-compose down

# Restore from backup
mongorestore --drop --gzip --archive=backup-file.gz

# Verify integrity
docker-compose exec backend node scripts/verify-integrity.js

# Start application
docker-compose up -d
```

---

## 🐳 DOCKER DEPLOYMENT REFERENCE

### Development Compose
```yaml
# docker-compose.dev.yml
services:
  backend:
    build: ./backend
    ports:
      - "5000:5000"
    volumes:
      - ./backend:/app
      - /app/node_modules
    environment:
      - NODE_ENV=development
    command: npm run dev

  frontend:
    build: ./frontend
    ports:
      - "5173:5173"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    command: npm run dev
```

### Production Compose
```yaml
# docker-compose.prod.yml
services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile.prod
    ports:
      - "5000:5000"
    environment:
      - NODE_ENV=production
    env_file:
      - ./backend/.env
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile.prod
    ports:
      - "5173:80"
    restart: unless-stopped
```

---

## 🔐 SECURITY CHECKLIST

**Pre-Production:**
- [ ] Strong JWT_SECRET (64+ characters)
- [ ] Strong HMAC_SECRET (64+ characters, NEVER change)
- [ ] Strong admin password
- [ ] HTTPS enabled
- [ ] CORS configured for production domain only
- [ ] Rate limiting enabled
- [ ] Firewall configured (only 80, 443, 22)
- [ ] SSH key-based authentication
- [ ] Database credentials rotated
- [ ] Redis password set
- [ ] Backup encryption enabled
- [ ] Monitoring alerts configured

---

## 📊 POST-DEPLOYMENT MONITORING

### Health Checks
```bash
# Basic health
curl https://app.yourdomain.com/health

# Detailed health
curl https://app.yourdomain.com/health/detailed

# Ledger integrity
curl https://app.yourdomain.com/api/v1/ledger/verify-chain \
  -H "Authorization: Bearer <admin-token>"
```

### Log Monitoring
```bash
# Application logs
docker-compose logs -f backend

# Error logs only
docker-compose logs backend | grep ERROR

# Nginx access logs
sudo tail -f /var/log/nginx/access.log

# Nginx error logs
sudo tail -f /var/log/nginx/error.log
```

### Performance Monitoring
```bash
# Container stats
docker stats

# Database connections
mongosh --eval "db.serverStatus().connections"

# Redis stats
redis-cli INFO stats
```

---

## 🚨 TROUBLESHOOTING

### Issue: Deployment Fails

**Check:**
```bash
# Docker logs
docker-compose logs

# Disk space
df -h

# Memory
free -h

# Environment variables
docker-compose config
```

### Issue: Health Check Fails

**Check:**
```bash
# Backend logs
docker-compose logs backend

# Database connection
mongosh $MONGODB_URI

# Redis connection
redis-cli -u $REDIS_URL ping
```

### Issue: Ledger Integrity Fails

**CRITICAL - Do not proceed with deployment**
```bash
# Verify backup exists
ls -lh backend/backups/

# Restore from backup
mongorestore --drop --gzip --archive=backup-file.gz

# Re-verify
node scripts/verify-integrity.js
```

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Maintainer:** DevOps Team
