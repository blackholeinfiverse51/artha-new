# ARTHA Debugging Guide

**Purpose:** Comprehensive troubleshooting guide for common failures  
**Owner:** All Maintainers  
**Critical:** First resource for problem resolution

---

## 🎯 DEBUGGING PHILOSOPHY

**Order of Operations:**
1. Check logs first
2. Verify environment variables
3. Test database connectivity
4. Check service dependencies
5. Review recent changes
6. Escalate if needed

---

## 📋 QUICK DIAGNOSTIC CHECKLIST

```bash
# 1. Check if services are running
docker ps  # or
pm2 list

# 2. Check logs
tail -f backend/logs/error.log
tail -f backend/logs/combined.log

# 3. Test database connection
node backend/scripts/test-connections.js

# 4. Verify environment
cat backend/.env | grep -v "SECRET\|PASSWORD"

# 5. Check system health
curl http://localhost:5000/health
```

---

## 🔴 DATABASE CONNECTION FAILURES

### **Symptom:**
```
Error: connect ECONNREFUSED 127.0.0.1:27017
MongoServerError: Authentication failed
```

### **Common Causes:**

#### 1. MongoDB Not Running
```bash
# Check if MongoDB is running
sudo systemctl status mongod  # Linux
brew services list | grep mongodb  # macOS
sc query MongoDB  # Windows

# Start MongoDB
sudo systemctl start mongod  # Linux
brew services start mongodb-community  # macOS
net start MongoDB  # Windows
```

#### 2. Wrong Connection String
```bash
# Check .env file
cat backend/.env | grep MONGODB_URI

# Should be:
MONGODB_URI=mongodb://localhost:27017/artha
# or for Atlas:
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/artha
```

#### 3. Authentication Failed
```bash
# Verify credentials
mongo mongodb://localhost:27017/artha -u username -p password

# Reset MongoDB auth (development only)
mongod --noauth
```

#### 4. Replica Set Not Configured
```bash
# Check replica set status
mongo
> rs.status()

# Initialize replica set (development)
mongo
> rs.initiate()

# Verify transactions available
node -e "require('./backend/src/config/database.js').default().then(() => console.log('Connected'))"
```

### **Solution Steps:**
1. Verify MongoDB is running
2. Check connection string in `.env`
3. Test connection: `node backend/scripts/test-connections.js`
4. Check firewall rules
5. Verify network connectivity
6. Check MongoDB logs: `/var/log/mongodb/mongod.log`

### **Prevention:**
- Use MongoDB Atlas for production (replica set by default)
- Set up monitoring alerts
- Document connection string format
- Use connection pooling

---

## 🔐 JWT TOKEN FAILURES

### **Symptom:**
```
401 Unauthorized
Error: jwt expired
Error: invalid signature
```

### **Common Causes:**

#### 1. Token Expired
```javascript
// Token lifetime: 15 minutes
// Check token expiry
const jwt = require('jsonwebtoken');
const decoded = jwt.decode(token);
console.log('Expires:', new Date(decoded.exp * 1000));
```

**Solution:** Use refresh token to get new access token
```http
POST /api/v1/auth/refresh
Content-Type: application/json

{
  "refreshToken": "<refresh_token>"
}
```

#### 2. Invalid Signature
```bash
# JWT_SECRET mismatch
# Check if JWT_SECRET changed
cat backend/.env | grep JWT_SECRET

# Verify token
node -e "
const jwt = require('jsonwebtoken');
const token = 'your_token_here';
const secret = process.env.JWT_SECRET;
try {
  const decoded = jwt.verify(token, secret);
  console.log('Valid:', decoded);
} catch (err) {
  console.log('Invalid:', err.message);
}
"
```

**Solution:** 
- Never change JWT_SECRET in production
- If changed, all users must re-login
- Clear localStorage on frontend

#### 3. Token Not Sent
```javascript
// Frontend: Check if token is attached
console.log('Token:', localStorage.getItem('token'));

// Backend: Check Authorization header
console.log('Headers:', req.headers.authorization);
```

**Solution:** Verify axios interceptor is configured
```javascript
// frontend/src/services/api.js
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

#### 4. Malformed Token
```bash
# Token should be: Bearer <token>
# Not: <token> or Bearer<token>

# Correct format
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### **Solution Steps:**
1. Check token expiry time
2. Verify JWT_SECRET hasn't changed
3. Confirm Authorization header format
4. Test with Postman/curl
5. Check frontend token storage
6. Review auth middleware logs

### **Prevention:**
- Implement token refresh mechanism
- Set appropriate expiry times
- Never log JWT_SECRET
- Use environment variables
- Implement token blacklist for logout

---

## 🔗 LEDGER HASH-CHAIN FAILURES

### **Symptom:**
```
Error: Hash verification failed
Error: Chain linkage broken at position 42
Error: prevHash mismatch
```

### **Common Causes:**

#### 1. Entry Modified After Posting
```bash
# Run integrity check
node backend/scripts/verify-integrity.js

# Output will show:
# ❌ Chain broken at position 42
# Expected prevHash: abc123...
# Actual prevHash: def456...
```

**Solution:** 
- **CRITICAL:** This indicates data tampering
- Restore from last known good backup
- Investigate who modified the entry
- Review audit logs

#### 2. HMAC_SECRET Changed
```bash
# Check if HMAC_SECRET changed
cat backend/.env | grep HMAC_SECRET

# Compare with backup
cat backup/.env | grep HMAC_SECRET
```

**Solution:**
- **CRITICAL:** Cannot fix without backup
- Restore HMAC_SECRET from backup
- If lost, must restore entire database
- All hashes will be invalid

#### 3. Database Corruption
```bash
# Check MongoDB integrity
mongod --repair

# Verify collections
mongo artha
> db.journalentries.find({status: 'posted'}).count()
> db.journalentries.find({hash: null}).count()  # Should be 0
```

**Solution:**
- Restore from backup
- Run database repair
- Verify all entries have hashes

#### 4. Concurrent Posting Race Condition
```javascript
// Two entries posted simultaneously
// Both get same prevHash
// Chain breaks

// Check for duplicate chainPositions
db.journalentries.aggregate([
  {$match: {status: 'posted'}},
  {$group: {_id: '$chainPosition', count: {$sum: 1}}},
  {$match: {count: {$gt: 1}}}
])
```

**Solution:**
- Use MongoDB transactions (requires replica set)
- Implement entry posting lock
- Verify transaction support enabled

### **Solution Steps:**
1. Run `verify-integrity.js` to identify break point
2. Check audit logs for modifications
3. Verify HMAC_SECRET unchanged
4. Check for database corruption
5. Restore from backup if needed
6. Implement preventive measures

### **Prevention:**
- **NEVER** modify posted entries
- **NEVER** change HMAC_SECRET
- Use transactions for posting
- Regular integrity checks
- Automated backups
- Audit log monitoring

---

## 🔌 REDIS CONNECTION FAILURES

### **Symptom:**
```
Error: connect ECONNREFUSED 127.0.0.1:6379
Redis connection failed
```

### **Common Causes:**

#### 1. Redis Not Running
```bash
# Check if Redis is running
redis-cli ping  # Should return PONG

# Start Redis
sudo systemctl start redis  # Linux
brew services start redis  # macOS
redis-server  # Manual start
```

#### 2. Wrong Redis URL
```bash
# Check .env file
cat backend/.env | grep REDIS_URL

# Should be:
REDIS_URL=redis://localhost:6379
# or for cloud:
REDIS_URL=redis://user:pass@host:6379
```

#### 3. Redis Password Required
```bash
# Test connection with password
redis-cli -a your_password ping

# Update .env
REDIS_URL=redis://:password@localhost:6379
```

### **Solution Steps:**
1. Check if Redis is running
2. Verify REDIS_URL in `.env`
3. Test connection: `redis-cli ping`
4. Check firewall rules
5. Review Redis logs

### **Graceful Degradation:**
```javascript
// System works without Redis (slower)
// Check if Redis is optional
cat backend/src/config/redis.js

// Should have fallback:
if (!redis) {
  logger.warn('Redis unavailable, continuing without cache');
}
```

### **Prevention:**
- Redis is optional in development
- Required for production performance
- Set up monitoring
- Use Redis Sentinel for HA

---

## 🔄 TRANSACTION ROLLBACK FAILURES

### **Symptom:**
```
Error: Transaction aborted
Error: Write conflict
MongoError: Transaction numbers are only allowed on a replica set member
```

### **Common Causes:**

#### 1. Not Running as Replica Set
```bash
# Check replica set status
mongo
> rs.status()

# If error: not running with --replSet
# Initialize replica set (development)
mongod --replSet rs0
mongo
> rs.initiate()
```

#### 2. Transaction Timeout
```javascript
// Default timeout: 60 seconds
// Check for long-running operations

// Increase timeout (if needed)
session.startTransaction({
  maxCommitTimeMS: 120000  // 2 minutes
});
```

#### 3. Write Conflict
```javascript
// Two transactions modifying same document
// One will fail and rollback

// Solution: Retry logic
const maxRetries = 3;
for (let i = 0; i < maxRetries; i++) {
  try {
    await withTransaction(async (session) => {
      // Your operations
    });
    break;  // Success
  } catch (err) {
    if (i === maxRetries - 1) throw err;
    await new Promise(r => setTimeout(r, 100 * (i + 1)));  // Backoff
  }
}
```

### **Solution Steps:**
1. Verify MongoDB replica set configured
2. Check transaction timeout settings
3. Implement retry logic for conflicts
4. Review transaction scope (keep small)
5. Check for deadlocks

### **Prevention:**
- Use MongoDB Atlas (replica set by default)
- Keep transactions short
- Implement retry logic
- Monitor transaction metrics
- Use optimistic locking

---

## 🌐 CORS ERRORS

### **Symptom:**
```
Access to XMLHttpRequest blocked by CORS policy
No 'Access-Control-Allow-Origin' header present
```

### **Common Causes:**

#### 1. Frontend URL Not Allowed
```javascript
// Check CORS configuration
// backend/src/server.js

// Should allow frontend origin
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');  // Development
  // or
  res.header('Access-Control-Allow-Origin', 'http://localhost:5173');  // Specific
  next();
});
```

#### 2. Missing Preflight Response
```javascript
// OPTIONS request not handled
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});
```

#### 3. Credentials Not Allowed
```javascript
// If using cookies/credentials
res.header('Access-Control-Allow-Credentials', 'true');

// Frontend must also set:
axios.defaults.withCredentials = true;
```

### **Solution Steps:**
1. Check CORS middleware in `server.js`
2. Verify frontend URL matches allowed origin
3. Test with curl (bypasses CORS)
4. Check browser console for exact error
5. Verify OPTIONS request handled

### **Prevention:**
- Configure CORS properly from start
- Use environment variables for origins
- Test with different browsers
- Document CORS configuration

---

## 📊 REPORT GENERATION FAILURES

### **Symptom:**
```
Error: Report generation timeout
Error: Cannot read property 'total' of undefined
Empty report data
```

### **Common Causes:**

#### 1. No Posted Entries
```bash
# Check if entries are posted
mongo artha
> db.journalentries.find({status: 'posted'}).count()

# If 0, post some entries
node backend/scripts/seed.js
```

#### 2. Date Range Invalid
```javascript
// Check date format
// Should be: YYYY-MM-DD
// Not: DD/MM/YYYY or MM/DD/YYYY

// Test with curl
curl "http://localhost:5000/api/v1/reports/profit-loss?startDate=2025-01-01&endDate=2025-12-31" \
  -H "Authorization: Bearer <token>"
```

#### 3. Large Dataset Timeout
```javascript
// Too many entries to process
// Check entry count
db.journalentries.find({status: 'posted'}).count()

// If > 10,000, optimize query
// Add date range filter
// Use aggregation pipeline
// Increase timeout
```

#### 4. Decimal Calculation Error
```javascript
// Check for invalid amounts
db.journalentries.find({
  'lines.debit': {$regex: /[^0-9.]/}
})

// Should return empty
// If not, fix invalid amounts
```

### **Solution Steps:**
1. Verify posted entries exist
2. Check date range format
3. Test with small date range
4. Check for invalid amounts
5. Review report service logs
6. Test individual report components

### **Prevention:**
- Validate date inputs
- Implement pagination for large datasets
- Cache report results
- Monitor report generation time
- Set reasonable timeouts

---

## 🔍 INTEGRATION FAILURES

### **InsightFlow Not Responding:**
```bash
# 1. Check if service is accessible
curl http://localhost:5000/api/v1/insightflow/ledger-summary \
  -H "Authorization: Bearer <token>"

# 2. Check logs
tail -f backend/logs/error.log | grep insightflow

# 3. Verify JWT token
node -e "console.log(require('jsonwebtoken').decode('your_token'))"

# 4. Check rate limits
# X-RateLimit-Remaining header

# 5. Test with fresh token
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"password"}'
```

### **File Upload Failing:**
```bash
# 1. Check uploads directory exists
ls -la backend/uploads/receipts/

# 2. Check permissions
chmod 755 backend/uploads/receipts/

# 3. Check disk space
df -h

# 4. Check file size limit
# Default: 10MB
# Increase in server.js if needed:
app.use(express.json({ limit: '50mb' }));

# 5. Test upload
curl -X POST http://localhost:5000/api/v1/expenses/ocr \
  -H "Authorization: Bearer <token>" \
  -F "receipt=@test.jpg"
```

### **Webhook Not Received:**
```bash
# 1. Check webhook URL accessible
curl -X POST https://your-webhook-url.com/webhook \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# 2. Check HMAC signature
# Verify signature calculation matches

# 3. Check timestamp
# Must be within 5-minute window

# 4. Review webhook logs
tail -f backend/logs/webhook.log

# 5. Test with webhook.site
# Use https://webhook.site for testing
```

---

## 🚨 PRODUCTION EMERGENCIES

### **System Down (500 Errors):**
```bash
# 1. Check if server is running
curl http://your-domain.com/health

# 2. Check server logs
tail -100 /var/log/artha/error.log

# 3. Restart services
pm2 restart artha-backend
pm2 restart artha-frontend

# 4. Check database connection
mongo mongodb://your-connection-string

# 5. Check system resources
top
df -h
free -m

# 6. Rollback if recent deployment
git log -1
git revert HEAD
pm2 restart all
```

### **Data Corruption:**
```bash
# 1. STOP all write operations immediately
pm2 stop artha-backend

# 2. Verify corruption
node backend/scripts/verify-integrity.js

# 3. Restore from backup
mongorestore --uri="mongodb://..." --archive=backup.archive

# 4. Verify restoration
node backend/scripts/verify-integrity.js

# 5. Restart services
pm2 start artha-backend

# 6. Notify users
# Send email about maintenance window
```

### **Security Breach:**
```bash
# 1. IMMEDIATELY rotate all secrets
# Generate new JWT_SECRET
# Generate new HMAC_SECRET (CAREFUL!)
# Update all API keys

# 2. Invalidate all sessions
# Clear Redis cache
redis-cli FLUSHALL

# 3. Force password reset
# Update all user passwords

# 4. Review audit logs
mongo artha
> db.auditlogs.find({timestamp: {$gte: ISODate("2025-02-19")}})

# 5. Check for unauthorized access
> db.journalentries.find({postedBy: {$nin: [authorized_users]}})

# 6. Restore from pre-breach backup if needed
```

---

## 📝 LOGGING & MONITORING

### **Log Locations:**
```bash
# Application logs
backend/logs/combined.log  # All logs
backend/logs/error.log     # Errors only
backend/logs/access.log    # HTTP requests

# System logs
/var/log/mongodb/mongod.log  # MongoDB
/var/log/redis/redis.log     # Redis
/var/log/nginx/error.log     # Nginx (if used)
```

### **Log Analysis:**
```bash
# Find errors in last hour
grep "ERROR" backend/logs/error.log | tail -100

# Count errors by type
grep "ERROR" backend/logs/error.log | awk '{print $5}' | sort | uniq -c

# Monitor logs in real-time
tail -f backend/logs/combined.log | grep -i "error\|warning"

# Search for specific error
grep -r "MongoError" backend/logs/

# Check log size
du -sh backend/logs/*
```

### **Health Monitoring:**
```bash
# Check system health
curl http://localhost:5000/health

# Detailed health check
curl http://localhost:5000/health/detailed

# Check specific components
curl http://localhost:5000/health/database
curl http://localhost:5000/health/redis
curl http://localhost:5000/health/integrations
```

---

## 🛠️ DEBUGGING TOOLS

### **Backend Debugging:**
```bash
# Enable debug mode
NODE_ENV=development DEBUG=* node backend/src/server.js

# Use Node debugger
node --inspect backend/src/server.js
# Then open chrome://inspect

# Use VS Code debugger
# Add to .vscode/launch.json:
{
  "type": "node",
  "request": "launch",
  "name": "Debug Backend",
  "program": "${workspaceFolder}/backend/src/server.js"
}
```

### **Database Debugging:**
```bash
# Enable MongoDB profiling
mongo artha
> db.setProfilingLevel(2)  # Log all operations
> db.system.profile.find().limit(10).pretty()

# Explain query
> db.journalentries.find({status: 'posted'}).explain("executionStats")

# Check indexes
> db.journalentries.getIndexes()

# Check collection stats
> db.journalentries.stats()
```

### **Network Debugging:**
```bash
# Test API with curl
curl -v http://localhost:5000/api/v1/health

# Test with specific headers
curl -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     http://localhost:5000/api/v1/invoices

# Test POST request
curl -X POST http://localhost:5000/api/v1/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"test@example.com","password":"password"}'

# Check network connectivity
ping your-domain.com
traceroute your-domain.com
```

---

## 📞 ESCALATION PROCEDURES

### **Level 1: Self-Service (0-30 minutes)**
1. Check this debugging guide
2. Review logs
3. Test with curl/Postman
4. Check recent changes
5. Restart services

### **Level 2: Team Support (30-60 minutes)**
1. Contact team member:
   - Backend issues → Vinayak
   - Frontend issues → Nikhil
   - Integration issues → Akash
2. Share error logs
3. Describe steps to reproduce
4. Share environment details

### **Level 3: Critical Escalation (60+ minutes)**
1. Declare incident
2. Notify all stakeholders
3. Create incident channel
4. Document all actions
5. Prepare rollback plan

### **Level 4: Emergency (Data Loss/Security)**
1. STOP all services immediately
2. Notify founder/governance
3. Engage security team
4. Preserve evidence
5. Execute recovery plan

---

## 🎓 DEBUGGING BEST PRACTICES

1. **Always check logs first**
2. **Reproduce the issue**
3. **Isolate the problem**
4. **Test one change at a time**
5. **Document the solution**
6. **Update this guide**
7. **Share learnings with team**

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Owner:** All Maintainers  
**Status:** Production Ready
