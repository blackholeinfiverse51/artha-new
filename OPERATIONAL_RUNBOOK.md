# ARTHA Operational Runbook

**Purpose:** Day-to-day operational procedures and troubleshooting  
**Audience:** DevOps, SRE, System Administrators  
**Status:** Production operations guide

---

## 🚀 SYSTEM STARTUP

### Development Environment

**Start All Services:**
```bash
cd /path/to/AI-Artha-main
docker-compose -f docker-compose.dev.yml up -d
```

**Verify Services:**
```bash
# Check container status
docker-compose ps

# Expected output:
# artha-backend-dev    Up    0.0.0.0:5000->5000/tcp
# artha-frontend-dev   Up    0.0.0.0:5173->5173/tcp
```

**Check Logs:**
```bash
# All services
docker-compose logs -f

# Backend only
docker-compose logs -f backend

# Frontend only
docker-compose logs -f frontend
```

**Health Verification:**
```bash
# Backend health
curl http://localhost:5000/health

# Expected: {"status":"healthy","uptime":123}

# Frontend access
curl http://localhost:5173

# Expected: HTML response
```

### Production Environment

**Pre-Start Checklist:**
- [ ] Database backup completed
- [ ] Environment variables verified
- [ ] SSL certificates valid
- [ ] Disk space sufficient (>20% free)
- [ ] Memory available (>2GB free)

**Start Services:**
```bash
cd /path/to/AI-Artha-main
docker-compose -f docker-compose.prod.yml up -d
```

**Post-Start Verification:**
```bash
# Health check
curl https://your-domain.com/health

# Detailed health
curl https://your-domain.com/health/detailed

# Verify ledger integrity
curl https://your-domain.com/api/v1/ledger/verify-chain \
  -H "Authorization: Bearer <admin-token>"
```

---

## 🛑 SYSTEM SHUTDOWN

### Graceful Shutdown

**Development:**
```bash
docker-compose -f docker-compose.dev.yml down
```

**Production:**
```bash
# Stop accepting new requests
# Wait for in-flight requests to complete (30 seconds)
docker-compose -f docker-compose.prod.yml down --timeout 30
```

### Emergency Shutdown

**Immediate Stop:**
```bash
docker-compose down --timeout 0
```

**Force Kill:**
```bash
docker-compose kill
```

---

## 🔄 SERVICE RESTART

### Restart Single Service

**Backend Only:**
```bash
docker-compose restart backend
```

**Frontend Only:**
```bash
docker-compose restart frontend
```

### Restart All Services

```bash
docker-compose restart
```

### Zero-Downtime Restart (Production)

**Rolling Restart:**
```bash
# Scale up
docker-compose up -d --scale backend=2

# Wait for new instance to be healthy
sleep 30

# Scale down old instance
docker-compose up -d --scale backend=1
```

---

## 📊 MONITORING

### Real-Time Monitoring

**Resource Usage:**
```bash
# CPU, Memory, Network
docker stats

# Disk usage
df -h

# Database size
du -sh /var/lib/mongodb
```

**Active Connections:**
```bash
# MongoDB connections
mongosh --eval "db.serverStatus().connections"

# Redis connections
redis-cli INFO clients
```

**Request Rate:**
```bash
# Tail access logs
docker-compose logs -f backend | grep "GET\|POST"

# Count requests per minute
docker-compose logs backend --since 1m | grep -c "HTTP"
```

### Health Endpoints

**Basic Health:**
```bash
curl http://localhost:5000/health
```

**Detailed Health:**
```bash
curl http://localhost:5000/health/detailed | jq
```

**Expected Response:**
```json
{
  "status": "healthy",
  "timestamp": "2025-02-19T10:30:00Z",
  "uptime": 86400,
  "database": {
    "status": "connected",
    "responseTime": 5
  },
  "redis": {
    "status": "connected",
    "responseTime": 2
  },
  "memory": {
    "used": "150MB",
    "total": "2GB",
    "percentage": 7.5
  },
  "disk": {
    "used": "10GB",
    "total": "100GB",
    "percentage": 10
  }
}
```

---

## 🔍 LOG ANALYSIS

### Log Locations

**Docker Logs:**
```bash
# Backend
docker-compose logs backend

# Frontend
docker-compose logs frontend
```

**File Logs:**
```bash
# Combined logs
tail -f backend/logs/combined.log

# Error logs only
tail -f backend/logs/error.log
```

### Log Filtering

**By Level:**
```bash
# Errors only
docker-compose logs backend | grep "ERROR"

# Warnings and errors
docker-compose logs backend | grep -E "WARN|ERROR"
```

**By Time:**
```bash
# Last 10 minutes
docker-compose logs backend --since 10m

# Last hour
docker-compose logs backend --since 1h

# Specific time range
docker-compose logs backend --since "2025-02-19T10:00:00" --until "2025-02-19T11:00:00"
```

**By Pattern:**
```bash
# Database errors
docker-compose logs backend | grep "MongoDB"

# Authentication failures
docker-compose logs backend | grep "401\|403"

# Ledger operations
docker-compose logs backend | grep "ledger"
```

### Log Analysis Commands

**Top Errors:**
```bash
grep "ERROR" backend/logs/error.log | \
  awk '{print $5}' | \
  sort | uniq -c | sort -rn | head -10
```

**Request Distribution:**
```bash
grep "HTTP" backend/logs/combined.log | \
  awk '{print $6}' | \
  sort | uniq -c | sort -rn
```

**Response Time Analysis:**
```bash
grep "HTTP" backend/logs/combined.log | \
  awk '{print $NF}' | \
  awk '{sum+=$1; count++} END {print "Avg:", sum/count "ms"}'
```

---

## 🐛 TROUBLESHOOTING PROCEDURES

### Issue: Application Not Starting

**Symptoms:**
- Container exits immediately
- Health check fails
- Port binding errors

**Diagnosis Steps:**
```bash
# 1. Check container logs
docker-compose logs backend

# 2. Check port availability
netstat -tuln | grep 5000

# 3. Verify environment variables
docker-compose config

# 4. Check disk space
df -h

# 5. Check memory
free -h
```

**Common Causes & Solutions:**

**Port Already in Use:**
```bash
# Find process using port
lsof -i :5000

# Kill process
kill -9 <PID>

# Or change port in docker-compose.yml
```

**Missing Environment Variables:**
```bash
# Verify .env file exists
ls -la backend/.env

# Check required variables
grep -E "MONGODB_URI|JWT_SECRET|HMAC_SECRET" backend/.env
```

**Database Connection Failed:**
```bash
# Test MongoDB connection
mongosh $MONGODB_URI

# Check MongoDB status
docker ps | grep mongo

# Restart MongoDB
docker restart mongo-container
```

### Issue: Slow Response Times

**Symptoms:**
- API requests taking >5 seconds
- Frontend loading slowly
- Timeout errors

**Diagnosis Steps:**
```bash
# 1. Check system resources
docker stats

# 2. Check database performance
mongosh --eval "db.currentOp()"

# 3. Check Redis status
redis-cli INFO stats

# 4. Check network latency
ping database-host
```

**Solutions:**

**High CPU Usage:**
```bash
# Identify heavy queries
mongosh --eval "db.currentOp({'secs_running': {$gte: 5}})"

# Kill long-running query
mongosh --eval "db.killOp(<opid>)"
```

**Memory Pressure:**
```bash
# Clear Redis cache
redis-cli FLUSHALL

# Restart application
docker-compose restart backend
```

**Database Slow:**
```bash
# Check indexes
cd backend
node scripts/create-indexes.js

# Analyze slow queries
mongosh --eval "db.setProfilingLevel(2)"
```

### Issue: Authentication Failures

**Symptoms:**
- 401 Unauthorized errors
- "jwt expired" messages
- Login not working

**Diagnosis Steps:**
```bash
# 1. Check JWT_SECRET
grep JWT_SECRET backend/.env

# 2. Verify user exists
mongosh artha --eval "db.users.findOne({email: 'admin@artha.local'})"

# 3. Check token expiration
# Decode JWT at jwt.io

# 4. Check auth middleware
docker-compose logs backend | grep "auth"
```

**Solutions:**

**JWT Secret Mismatch:**
```bash
# Ensure JWT_SECRET is consistent
# Restart application after changing
docker-compose restart backend
```

**Token Expired:**
```bash
# User needs to re-login
# Or use refresh token endpoint
curl -X POST http://localhost:5000/api/v1/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken": "<token>"}'
```

**User Locked:**
```bash
# Unlock user in database
mongosh artha --eval "db.users.updateOne(
  {email: 'user@example.com'},
  {$set: {isActive: true}}
)"
```

### Issue: Ledger Integrity Failure

**Symptoms:**
- Hash verification fails
- "Chain linkage broken" error
- Reports showing incorrect data

**Diagnosis Steps:**
```bash
# 1. Run integrity check
cd backend
node scripts/verify-integrity.js

# 2. Check specific entry
curl http://localhost:5000/api/v1/ledger/entries/<id>/verify \
  -H "Authorization: Bearer <token>"

# 3. Verify HMAC_SECRET
grep HMAC_SECRET backend/.env

# 4. Check for manual database edits
mongosh artha --eval "db.journalentries.find().sort({updatedAt: -1}).limit(10)"
```

**Solutions:**

**CRITICAL: This is a serious issue**

**If HMAC_SECRET Changed:**
```bash
# CANNOT fix - restore from backup
# HMAC_SECRET must never change after entries exist
```

**If Database Manually Edited:**
```bash
# 1. Stop application
docker-compose down

# 2. Restore from last good backup
mongorestore --drop --gzip --archive=backup-file.gz

# 3. Verify integrity
cd backend
node scripts/verify-integrity.js

# 4. Start application
docker-compose up -d
```

**If Corruption Detected:**
```bash
# 1. Identify corruption point
node scripts/verify-integrity.js

# 2. Restore from backup before corruption
# 3. Re-enter transactions after corruption point
# 4. Verify integrity again
```

### Issue: Database Connection Lost

**Symptoms:**
- "MongoServerSelectionError"
- "Connection timeout"
- All API requests failing

**Diagnosis Steps:**
```bash
# 1. Check MongoDB status
docker ps | grep mongo

# 2. Test connection
mongosh $MONGODB_URI

# 3. Check network
ping mongodb-host

# 4. Check MongoDB logs
docker logs mongo-container
```

**Solutions:**

**MongoDB Down:**
```bash
# Restart MongoDB
docker restart mongo-container

# Wait for startup
sleep 10

# Restart application
docker-compose restart backend
```

**Network Issue:**
```bash
# Check firewall
sudo iptables -L

# Check DNS
nslookup mongodb-host

# Check connectivity
telnet mongodb-host 27017
```

**Connection Pool Exhausted:**
```bash
# Restart application
docker-compose restart backend

# Increase pool size in code if needed
# mongoose.connect(uri, { maxPoolSize: 50 })
```

### Issue: Redis Connection Failed

**Symptoms:**
- "Redis connection refused"
- Caching not working
- Slow report generation

**Diagnosis Steps:**
```bash
# 1. Check Redis status
docker ps | grep redis

# 2. Test connection
redis-cli ping

# 3. Check Redis logs
docker logs redis-container
```

**Solutions:**

**Redis Down:**
```bash
# Restart Redis
docker restart redis-container

# Application continues without cache (graceful degradation)
# No restart needed
```

**Redis Memory Full:**
```bash
# Check memory usage
redis-cli INFO memory

# Clear cache
redis-cli FLUSHALL

# Increase memory limit
# Edit redis.conf: maxmemory 2gb
```

---

## 💾 BACKUP PROCEDURES

### Manual Backup

**Database Backup:**
```bash
cd backend
node scripts/backup-database.js
```

**Backup Location:**
```
backend/backups/artha-backup-YYYYMMDD-HHMMSS.gz
```

**Verify Backup:**
```bash
# Check file exists and size
ls -lh backend/backups/

# Test restore to temp database
mongorestore --gzip --archive=backup-file.gz \
  --nsFrom="artha.*" --nsTo="artha_test.*"
```

### Automated Backup

**Setup Cron Job:**
```bash
# Edit crontab
crontab -e

# Add daily backup at 2 AM
0 2 * * * cd /path/to/artha/backend && node scripts/backup-database.js

# Add weekly backup retention cleanup (keep last 30 days)
0 3 * * 0 find /path/to/artha/backend/backups -name "*.gz" -mtime +30 -delete
```

### Restore Procedure

**Full Restore:**
```bash
# 1. Stop application
docker-compose down

# 2. Restore database
mongorestore --drop --gzip --archive=backup-file.gz

# 3. Verify integrity
cd backend
node scripts/verify-integrity.js

# 4. Start application
docker-compose up -d

# 5. Verify health
curl http://localhost:5000/health
```

**Partial Restore (Specific Collection):**
```bash
# Restore only invoices
mongorestore --gzip --archive=backup-file.gz \
  --nsInclude="artha.invoices"
```

---

## 🔐 SECURITY OPERATIONS

### Rotate JWT Secret

**CRITICAL: This invalidates all active sessions**

```bash
# 1. Generate new secret
openssl rand -base64 32

# 2. Update .env
JWT_SECRET=<new-secret>

# 3. Restart application
docker-compose restart backend

# 4. All users must re-login
```

### Rotate API Keys

**For External Integrations:**
```bash
# 1. Generate new key
openssl rand -hex 32

# 2. Update .env
INTEGRATION_API_KEY=<new-key>

# 3. Update external systems
# 4. Restart application
docker-compose restart backend
```

### Review Access Logs

**Failed Login Attempts:**
```bash
grep "401" backend/logs/combined.log | \
  grep "auth/login" | \
  awk '{print $4}' | \
  sort | uniq -c | sort -rn
```

**Suspicious Activity:**
```bash
# Multiple failed attempts from same IP
grep "401" backend/logs/combined.log | \
  awk '{print $3}' | \
  sort | uniq -c | \
  awk '$1 > 10 {print}'
```

### Block IP Address

**Temporary Block:**
```bash
# Add to firewall
sudo iptables -A INPUT -s <IP> -j DROP

# Verify
sudo iptables -L
```

**Permanent Block:**
```bash
# Add to .env
BLOCKED_IPS=192.168.1.100,10.0.0.50

# Restart application
docker-compose restart backend
```

---

## 📈 PERFORMANCE TUNING

### Database Optimization

**Create Indexes:**
```bash
cd backend
node scripts/create-indexes.js
```

**Analyze Query Performance:**
```bash
# Enable profiling
mongosh artha --eval "db.setProfilingLevel(2)"

# View slow queries
mongosh artha --eval "db.system.profile.find().sort({ts: -1}).limit(10)"

# Disable profiling
mongosh artha --eval "db.setProfilingLevel(0)"
```

### Cache Optimization

**Clear Cache:**
```bash
redis-cli FLUSHALL
```

**Adjust TTL:**
```javascript
// In cache.service.js
const CACHE_TTL = 300; // 5 minutes (default)
// Increase for less frequent updates
// Decrease for more real-time data
```

### Application Tuning

**Increase Worker Processes:**
```javascript
// In server.js (for production)
const cluster = require('cluster');
const numCPUs = require('os').cpus().length;

if (cluster.isMaster) {
  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }
} else {
  // Start server
}
```

**Adjust Connection Pool:**
```javascript
// In database.js
mongoose.connect(uri, {
  maxPoolSize: 50, // Increase for high traffic
  minPoolSize: 10
});
```

---

## 🚨 INCIDENT RESPONSE

### Severity Levels

**P0 - Critical (System Down)**
- Response Time: Immediate
- All hands on deck
- Customer communication required

**P1 - High (Major Feature Down)**
- Response Time: 15 minutes
- Escalate to on-call engineer
- Status page update

**P2 - Medium (Performance Degraded)**
- Response Time: 1 hour
- Monitor and investigate
- Plan fix for next deployment

**P3 - Low (Minor Issue)**
- Response Time: Next business day
- Add to backlog
- Fix in regular cycle

### Incident Checklist

**Detection:**
- [ ] Alert received or issue reported
- [ ] Severity assessed
- [ ] Incident ticket created
- [ ] On-call engineer notified

**Response:**
- [ ] Incident acknowledged
- [ ] Initial investigation started
- [ ] Status page updated
- [ ] Stakeholders notified

**Resolution:**
- [ ] Root cause identified
- [ ] Fix implemented
- [ ] Verification completed
- [ ] Monitoring confirmed

**Post-Mortem:**
- [ ] Incident timeline documented
- [ ] Root cause analysis completed
- [ ] Action items identified
- [ ] Prevention measures implemented

---

## 📞 ESCALATION CONTACTS

### On-Call Rotation

**Primary On-Call:**
- Name: [Engineer Name]
- Phone: [Phone Number]
- Email: [Email]
- Hours: 24/7

**Secondary On-Call:**
- Name: [Engineer Name]
- Phone: [Phone Number]
- Email: [Email]
- Hours: Business hours

### Escalation Path

**Level 1: On-Call Engineer**
- Initial response
- Basic troubleshooting
- Escalate if needed

**Level 2: Backend Owner (Vinayak)**
- Complex backend issues
- Database problems
- Ledger integrity issues

**Level 3: Integration Engineer (Akash)**
- External system issues
- Integration failures
- API connectivity

**Level 4: Frontend Owner (Nikhil)**
- UI/UX issues
- Frontend bugs
- Client-side errors

**Level 5: Governance/Founder**
- Business decisions
- Major incidents
- Customer escalations

---

## ✅ DAILY OPERATIONS CHECKLIST

### Morning Checks (9 AM)

- [ ] Check system health
- [ ] Review overnight logs
- [ ] Verify backup completed
- [ ] Check disk space
- [ ] Review monitoring alerts
- [ ] Check integration health

### Afternoon Checks (2 PM)

- [ ] Monitor resource usage
- [ ] Check error rates
- [ ] Review slow queries
- [ ] Verify cache hit rate

### Evening Checks (6 PM)

- [ ] Review day's incidents
- [ ] Check pending alerts
- [ ] Verify backup schedule
- [ ] Update on-call notes

### Weekly Tasks (Monday)

- [ ] Review weekly metrics
- [ ] Analyze performance trends
- [ ] Plan capacity upgrades
- [ ] Review security logs
- [ ] Update documentation

### Monthly Tasks (1st of Month)

- [ ] Rotate API keys
- [ ] Review access controls
- [ ] Audit user accounts
- [ ] Clean old backups
- [ ] Update dependencies
- [ ] Performance review

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Maintained By:** Operations Team
