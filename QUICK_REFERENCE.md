# ARTHA Quick Reference Card

**Keep this handy for daily operations**

---

## 🚀 QUICK START

```bash
# Start system
docker-compose -f docker-compose.dev.yml up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f backend

# Stop system
docker-compose down
```

---

## 🔍 HEALTH CHECKS

```bash
# Basic health
curl http://localhost:5000/health

# Detailed health
curl http://localhost:5000/health/detailed

# Verify ledger
cd backend && node scripts/verify-integrity.js
```

---

## 💾 BACKUP & RESTORE

```bash
# Backup
cd backend && node scripts/backup-database.js

# Restore
mongorestore --drop --gzip --archive=backup-file.gz

# Verify after restore
node scripts/verify-integrity.js
```

---

## 🐛 TROUBLESHOOTING

**System not starting:**
```bash
docker-compose logs backend
docker ps -a
df -h  # Check disk space
```

**Database connection failed:**
```bash
mongosh $MONGODB_URI
docker restart mongo-container
```

**Ledger integrity failed:**
```bash
# CRITICAL - Stop system
docker-compose down
# Restore from backup
mongorestore --drop --gzip --archive=backup-file.gz
# Verify
node scripts/verify-integrity.js
```

---

## 📊 MONITORING

```bash
# Container stats
docker stats

# Database connections
mongosh --eval "db.serverStatus().connections"

# Redis stats
redis-cli INFO stats

# Error logs
docker-compose logs backend | grep ERROR
```

---

## 🔐 SECURITY

**Rotate JWT Secret:**
```bash
# Generate new secret
openssl rand -base64 32

# Update .env
JWT_SECRET=<new-secret>

# Restart
docker-compose restart backend
```

**NEVER change HMAC_SECRET after entries exist!**

---

## 📞 ESCALATION

**Level 1:** Check documentation  
**Level 2:** Check runbook  
**Level 3:** Ask team  
**Level 4:** On-call engineer  
**Level 5:** Original developer (critical only)

---

## 🔑 DEFAULT CREDENTIALS

```
Admin:
  Email: admin@artha.local
  Password: Admin@123456

Accountant:
  Email: accountant@artha.local
  Password: Accountant@123456
```

---

## 📚 DOCUMENTATION

- **Overview:** README.md
- **Architecture:** ARCHITECTURE.md
- **Data Flow:** DATA_FLOW.md
- **Deployment:** DEPLOYMENT_GUIDE.md
- **Operations:** OPERATIONAL_RUNBOOK.md
- **FAQ:** FAQ.md
- **Index:** DOCUMENTATION_INDEX.md

---

## ⚠️ CRITICAL RULES

1. **NEVER** modify posted journal entries
2. **NEVER** change HMAC_SECRET after entries exist
3. **ALWAYS** verify integrity after database operations
4. **ALWAYS** backup before major changes
5. **ALWAYS** test in development first

---

## 🎯 COMMON TASKS

**Create Invoice:**
```
POST /api/v1/invoices
→ Send: POST /api/v1/invoices/:id/send
→ Payment: POST /api/v1/invoices/:id/payment
```

**Approve Expense:**
```
POST /api/v1/expenses
→ Approve: POST /api/v1/expenses/:id/approve
→ Record: POST /api/v1/expenses/:id/record
```

**Generate Report:**
```
GET /api/v1/reports/profit-loss?startDate=2025-01-01&endDate=2025-12-31
GET /api/v1/reports/balance-sheet?asOfDate=2025-12-31
```

---

**Version:** 1.0  
**Updated:** February 2025
