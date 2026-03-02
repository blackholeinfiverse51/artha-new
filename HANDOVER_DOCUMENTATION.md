# ARTHA System Handover Documentation

**Purpose:** Transform ARTHA from developer-owned to process-owned system  
**Success Criteria:** New maintainers can run, deploy, debug, and extend without contacting original developers  
**Date:** February 2025  
**Status:** Knowledge Transfer Document

---

## 🎯 HANDOVER OBJECTIVE

This document removes **hidden knowledge** and ensures:
- ✅ System is understandable by any competent engineer
- ✅ No implicit assumptions or undocumented flows
- ✅ Deployment is reproducible anywhere
- ✅ Integrations are discoverable
- ✅ Operational procedures are clear

---

## 👥 OWNERSHIP STRUCTURE

### Backend Owner: Vinayak
**Responsibilities:**
- APIs and endpoints
- Database schema and migrations
- Ledger logic and integrity
- Authentication and authorization
- Business rules implementation

**Key Files:**
- `backend/src/services/*.service.js` - Business logic
- `backend/src/models/*.js` - Database schemas
- `backend/src/controllers/*.controller.js` - API handlers
- `backend/src/middleware/*.js` - Security and validation

### Frontend Owner: Nikhil
**Responsibilities:**
- UI behavior and components
- API consumption patterns
- User flows and navigation
- State management

**Key Files:**
- `frontend/src/pages/**/*.jsx` - Page components
- `frontend/src/components/**/*.jsx` - Reusable components
- `frontend/src/services/api.js` - API client
- `frontend/src/store/*.js` - State management

### Integration Engineer: Akash
**Responsibilities:**
- External system communication
- Workflow integration
- InsightFlow connection
- Bucket storage integration
- Core platform sync

**Key Files:**
- `backend/src/services/insightflow.service.js`
- `backend/src/controllers/insightflow.controller.js`
- Integration endpoints in routes

---

## 🏗️ SYSTEM ARCHITECTURE

### Conceptual Model

ARTHA is a **Ledger-Driven Financial Operating System**

```
┌─────────────────────────────────────────────────┐
│           USER ACTIONS (Business Events)         │
│  Invoice │ Expense │ Payroll │ TDS │ GST        │
└─────────────┬───────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────┐
│         LEDGER ENGINE (Source of Truth)          │
│  • Double-entry validation                       │
│  • Hash-chain integrity (HMAC-SHA256)           │
│  • Immutable audit trail                        │
│  • ACID transactions                            │
└─────────────┬───────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────┐
│         REPORTS (Derived Truth)                  │
│  P&L │ Balance Sheet │ Cash Flow │ Trial Balance│
└─────────────────────────────────────────────────┘
```

### Critical Principle
**Reports NEVER trust business records directly**  
Reports read ONLY from ledger → ensures financial integrity

---

## 📊 DATA FLOW DOCUMENTATION

### 1. Invoice Flow (Revenue Recognition)

```
Step 1: CREATE INVOICE (Draft)
├─ User Action: POST /api/v1/invoices
├─ Database: Invoice.create({ status: 'draft' })
└─ Accounting Impact: NONE (draft state)

Step 2: SEND INVOICE
├─ User Action: POST /api/v1/invoices/:id/send
├─ Status Change: draft → sent
├─ Ledger Entry Created:
│   DR Accounts Receivable (1100): ₹106,200
│   CR Revenue (4000):              ₹90,000
│   CR GST Payable (2200):          ₹16,200
├─ Hash Chain: Entry linked to previous entry
└─ Account Balances: Updated automatically

Step 3: RECORD PAYMENT
├─ User Action: POST /api/v1/invoices/:id/payment
├─ Status Change: sent → partial/paid
├─ Ledger Entry Created:
│   DR Cash/Bank (1010):            ₹106,200
│   CR Accounts Receivable (1100):  ₹106,200
└─ Invoice.amountPaid updated

Step 4: REPORTING
├─ Balance Sheet reads AR balance from ledger
├─ P&L reads Revenue from ledger
└─ Cash Flow reads Cash movements from ledger
```

**Critical Points:**
- Invoice status change MUST trigger ledger posting
- Ledger posting MUST succeed before status update commits
- If ledger fails → entire transaction rolls back
- Reports calculate from ledger, NOT from invoice table

### 2. Expense Flow (Expense Recognition)

```
Step 1: CREATE EXPENSE
├─ User Action: POST /api/v1/expenses
├─ Database: Expense.create({ status: 'pending' })
├─ Optional: OCR receipt scanning
└─ Accounting Impact: NONE (pending approval)

Step 2: APPROVE EXPENSE
├─ User Action: POST /api/v1/expenses/:id/approve
├─ Status Change: pending → approved
├─ Approver: Admin or Accountant role
└─ Accounting Impact: NONE (not recorded yet)

Step 3: RECORD EXPENSE
├─ User Action: POST /api/v1/expenses/:id/record
├─ Status Change: approved → recorded
├─ Ledger Entry Created:
│   DR Expense Account (6xxx): ₹5,900
│   CR Cash/Bank (1010):       ₹5,900
├─ Expense.journalEntryId = entryId
└─ Account Balances: Updated

Step 4: REPORTING
├─ P&L reads Expense from ledger
├─ Cash Flow reads Cash outflow from ledger
└─ Expense breakdown reads from ledger by category
```

**Critical Points:**
- Approval workflow prevents unauthorized expenses
- Only recorded expenses affect financial statements
- Category mapping to chart of accounts is in service layer
- Input GST credit tracked for GST filing

### 3. TDS Flow (Tax Deduction at Source)

```
Step 1: CREATE TDS ENTRY
├─ User Action: POST /api/v1/tds/entries
├─ Database: TDSEntry.create({ status: 'pending' })
├─ Auto-calculation:
│   • tdsAmount = paymentAmount × tdsRate
│   • netPayable = paymentAmount - tdsAmount
│   • quarter = derived from transactionDate
│   • financialYear = derived from transactionDate
└─ Accounting Impact: NONE

Step 2: RECORD DEDUCTION
├─ User Action: POST /api/v1/tds/entries/:id/deduct
├─ Status Change: pending → deducted
├─ Ledger Entry Created:
│   DR Expense Account:     ₹50,000
│   CR TDS Payable (2300):  ₹5,000
│   CR Cash/Bank:           ₹45,000
└─ TDSEntry.journalEntryId = entryId

Step 3: RECORD CHALLAN
├─ User Action: POST /api/v1/tds/entries/:id/challan
├─ Status Change: deducted → deposited
├─ Fields Updated: challanNumber, challanDate, bankBSR
└─ Accounting Impact: NONE (already in ledger)

Step 4: FILE RETURN
├─ User Action: Generate Form 26Q
├─ Status Change: deposited → filed
└─ Export: JSON/CSV for government portal
```

**Critical Points:**
- TDS sections (194A-194Q) have different rates
- Quarter calculation: Q1(Apr-Jun), Q2(Jul-Sep), Q3(Oct-Dec), Q4(Jan-Mar)
- Financial year: Apr 1 to Mar 31
- Form 26Q groups by deductee PAN

### 4. GST Filing Flow

```
Step 1: GENERATE GSTR-1 (Outward Supplies)
├─ User Action: GET /api/v1/gst/filing-packet/gstr-1?period=2025-02
├─ Data Source: Invoices with status sent/partial/paid
├─ Categorization:
│   • B2B: customerGSTIN present
│   • B2C: customerGSTIN absent
│   • Export: isExport flag
├─ Tax Calculation:
│   • Intrastate: CGST + SGST (split 50/50)
│   • Interstate: IGST (full amount)
└─ Output: Filing-ready JSON

Step 2: GENERATE GSTR-3B (Tax Summary)
├─ User Action: GET /api/v1/gst/filing-packet/gstr-3b?period=2025-02
├─ Output GST: Sum of invoice taxAmount
├─ Input GST: Sum of expense taxAmount
├─ Net Payable: Output GST - Input GST
└─ Output: Reconciliation data

Step 3: EXPORT FOR FILING
├─ User Action: GET /api/v1/gst/filing-packet/export
├─ Format: JSON or CSV
└─ Upload to government portal
```

**Critical Points:**
- Period format: YYYY-MM
- B2B requires valid GSTIN (15 characters)
- CGST/SGST for same state, IGST for different state
- Input tax credit from recorded expenses only

---

## 🔐 LEDGER INTEGRITY SYSTEM

### Hash-Chain Mechanism

**Purpose:** Tamper-proof audit trail using cryptographic linking

```
Genesis Entry (Position 0)
├─ prevHash: '0'
├─ hash: HMAC-SHA256(entryData + '0')
└─ chainPosition: 0
    ↓
Entry 1
├─ prevHash: hash of Entry 0
├─ hash: HMAC-SHA256(entryData + prevHash)
└─ chainPosition: 1
    ↓
Entry 2
├─ prevHash: hash of Entry 1
├─ hash: HMAC-SHA256(entryData + prevHash)
└─ chainPosition: 2
```

### Hash Calculation Algorithm

**File:** `backend/src/models/JournalEntry.js`

```javascript
computeHash(entryData, prevHash) {
  // Stable field ordering prevents hash variation
  const stableData = {
    entryNumber: entryData.entryNumber,
    date: entryData.date.toISOString(),
    description: entryData.description,
    lines: entryData.lines
      .map(line => ({
        account: line.account.toString(),
        debit: line.debit || '0',
        credit: line.credit || '0'
      }))
      .sort((a, b) => a.account.localeCompare(b.account)),
    status: entryData.status,
    reference: entryData.reference || '',
    prevHash: prevHash
  };
  
  const payload = JSON.stringify(stableData);
  const hmacSecret = process.env.HMAC_SECRET;
  
  return crypto.createHmac('sha256', hmacSecret)
    .update(payload)
    .digest('hex');
}
```

### Verification Process

**File:** `backend/src/services/ledger.service.js`

```javascript
verifyLedgerChain() {
  1. Fetch all posted entries (sorted by chainPosition)
  2. Start with expectedPrevHash = '0'
  3. For each entry:
     a. Verify entry.prevHash === expectedPrevHash
     b. Recompute hash from entry data
     c. Verify computed hash === entry.hash
     d. Set expectedPrevHash = entry.hash
  4. Return: { isValid, totalEntries, errors }
}
```

### Tamper Detection

**Scenario 1: Entry Modified**
- Hash recomputation fails
- Verification returns error at that position

**Scenario 2: Entry Deleted**
- Chain breaks (prevHash mismatch)
- All subsequent entries become invalid

**Scenario 3: Entry Inserted**
- prevHash doesn't match previous entry
- Chain integrity fails

**Protection:**
- Entries with status='posted' are immutable
- Voiding creates reversing entry (preserves chain)
- Hash verification runs on every critical operation

---

## 🔧 DEPLOYMENT GUIDE

### Prerequisites Checklist

```bash
✓ Node.js 18+ installed
✓ Docker & Docker Compose installed
✓ MongoDB 7+ (replica set for transactions)
✓ Redis 7+ (optional, graceful degradation)
✓ Git configured
✓ Environment variables prepared
```

### Development Setup (Step-by-Step)

**1. Clone Repository**
```bash
git clone <repository-url>
cd AI-Artha-main
```

**2. Backend Setup**
```bash
cd backend

# Copy environment template
cp .env.example .env

# Edit .env with your values
nano .env

# Install dependencies
npm install

# Create database indexes
npm run create-indexes

# Seed initial data
npm run seed
npm run seed:tds

# Verify integrity
npm run verify:integrity
```

**3. Frontend Setup**
```bash
cd ../frontend

# Copy environment template
cp .env.example .env

# Edit .env
nano .env

# Install dependencies
npm install
```

**4. Start Development Stack**
```bash
# From project root
docker-compose -f docker-compose.dev.yml up -d

# Check logs
docker-compose -f docker-compose.dev.yml logs -f
```

**5. Access Application**
- Frontend: http://localhost:5173
- Backend API: http://localhost:5000
- API Health: http://localhost:5000/health

**6. Default Credentials**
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

### Production Deployment

**1. Environment Configuration**
```bash
# Backend production .env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/artha
REDIS_URL=redis://production-redis:6379
JWT_SECRET=<strong-random-secret>
HMAC_SECRET=<strong-random-secret>
```

**2. Build Docker Images**
```bash
# Backend
cd backend
docker build -f Dockerfile.prod -t artha-backend:latest .

# Frontend
cd ../frontend
docker build -f Dockerfile.prod -t artha-frontend:latest .
```

**3. Deploy with Docker Compose**
```bash
docker-compose -f docker-compose.prod.yml up -d
```

**4. Verify Deployment**
```bash
# Check health
curl http://your-domain/health

# Check detailed health
curl http://your-domain/health/detailed

# Verify ledger integrity
curl http://your-domain/api/v1/ledger/verify-chain
```

### MongoDB Replica Set Setup

**Why Required:** Transactions need replica set

**Local Development:**
```bash
# Start MongoDB as replica set
docker run -d --name mongo-rs \
  -p 27017:27017 \
  mongo:7 --replSet rs0

# Initialize replica set
docker exec -it mongo-rs mongosh --eval "rs.initiate()"
```

**Production:** Use MongoDB Atlas (replica set by default)

---

## 📖 OPERATIONAL RUNBOOK

### Daily Operations

**Starting the System**
```bash
# Development
docker-compose -f docker-compose.dev.yml up -d

# Production
docker-compose -f docker-compose.prod.yml up -d

# Check status
docker-compose ps
```

**Stopping the System**
```bash
# Graceful shutdown
docker-compose down

# Force stop
docker-compose down -v
```

**Restarting Services**
```bash
# Restart backend only
docker-compose restart backend

# Restart all
docker-compose restart
```

### Health Monitoring

**Endpoints:**
```bash
# Basic health
GET /health
Response: { status: 'healthy', uptime: 12345 }

# Detailed health
GET /health/detailed
Response: {
  status: 'healthy',
  database: 'connected',
  redis: 'connected',
  memory: { used: '150MB', total: '2GB' },
  uptime: 12345
}

# Readiness probe (K8s)
GET /ready

# Liveness probe (K8s)
GET /live
```

**Monitoring Commands:**
```bash
# View logs
docker-compose logs -f backend
docker-compose logs -f frontend

# Check resource usage
docker stats

# Check disk space
df -h
```

### Backup Procedures

**Database Backup**
```bash
# Manual backup
cd backend
node scripts/backup-database.js

# Backup location
./backups/artha-backup-YYYYMMDD-HHMMSS.gz
```

**Automated Backup (Cron)**
```bash
# Add to crontab
0 2 * * * cd /path/to/artha/backend && node scripts/backup-database.js
```

**Restore Procedure**
```bash
# Stop application
docker-compose down

# Restore database
mongorestore --gzip --archive=backup-file.gz

# Verify integrity
cd backend
node scripts/verify-integrity.js

# Start application
docker-compose up -d
```

---

## 🐛 DEBUGGING GUIDE

### Common Failure Categories

#### 1. Database Failures

**Symptom:** Connection errors, timeout
```
Error: MongoServerSelectionError: connect ECONNREFUSED
```

**Diagnosis:**
```bash
# Check MongoDB status
docker ps | grep mongo

# Check MongoDB logs
docker logs mongo-container

# Test connection
mongosh mongodb://localhost:27017/artha
```

**Solutions:**
- Verify MONGODB_URI in .env
- Check MongoDB is running
- Verify network connectivity
- Check firewall rules

#### 2. JWT Authentication Failures

**Symptom:** 401 Unauthorized
```
Error: jwt expired / jwt malformed
```

**Diagnosis:**
```bash
# Check JWT_SECRET matches
grep JWT_SECRET backend/.env

# Verify token in request
# Check Authorization header: Bearer <token>
```

**Solutions:**
- Clear localStorage and re-login
- Verify JWT_SECRET is consistent
- Check token expiration (default 15m)
- Use refresh token endpoint

#### 3. Ledger Integrity Failures

**Symptom:** Hash verification fails
```
Error: Entry hash verification failed - possible tampering
```

**Diagnosis:**
```bash
# Run integrity check
cd backend
node scripts/verify-integrity.js

# Check specific entry
curl http://localhost:5000/api/v1/ledger/entries/:id/verify
```

**Solutions:**
- **CRITICAL:** Do NOT modify posted entries
- Check HMAC_SECRET consistency
- Verify database hasn't been manually edited
- Restore from backup if corruption detected

#### 4. Integration Failures

**Symptom:** External API errors
```
Error: ECONNREFUSED / 503 Service Unavailable
```

**Diagnosis:**
```bash
# Check integration endpoints
curl -v http://external-service/health

# Check network connectivity
ping external-service

# Review integration logs
docker-compose logs backend | grep integration
```

**Solutions:**
- Verify external service is running
- Check API keys/credentials
- Review rate limits
- Implement retry logic

### Debug Mode

**Enable Verbose Logging:**
```bash
# Backend .env
LOG_LEVEL=debug
NODE_ENV=development

# Restart
docker-compose restart backend
```

**View Debug Logs:**
```bash
# Real-time
docker-compose logs -f backend

# File logs
tail -f backend/logs/combined.log
tail -f backend/logs/error.log
```

---

## 🧪 TESTING GUIDE

### Running Tests

**All Tests:**
```bash
cd backend
npm run test:all
```

**Specific Test Suites:**
```bash
npm run test:ledger          # Hash-chain verification
npm run test:invoice         # Invoice lifecycle
npm run test:expense         # Expense workflow
npm run test:gst             # GST filing
npm run test:tds             # TDS management
npm run test:integration     # Full system integration
```

### Manual Testing Checklist

**Invoice Flow Test:**
```bash
1. Create invoice (draft)
   POST /api/v1/invoices
   
2. Send invoice
   POST /api/v1/invoices/:id/send
   Verify: Journal entry created
   
3. Record payment
   POST /api/v1/invoices/:id/payment
   Verify: Payment entry created
   
4. Check reports
   GET /api/v1/reports/profit-loss
   Verify: Revenue appears
```

**Ledger Integrity Test:**
```bash
1. Create multiple journal entries
2. Post all entries
3. Run verification
   GET /api/v1/ledger/verify-chain
4. Expected: { isValid: true, errors: [] }
```

**GST Filing Test:**
```bash
1. Create invoices with GST
2. Send invoices
3. Generate GSTR-1
   GET /api/v1/gst/filing-packet/gstr-1?period=2025-02
4. Verify: B2B/B2C categorization correct
5. Verify: CGST+SGST or IGST calculated
```

### System Understanding Tests

**Purpose:** Verify maintainer understands system

**Test 1: Create Invoice → Verify Ledger**
```
Action: Create and send invoice
Question: Where is the revenue recorded?
Answer: In ledger, account 4000 (Revenue)
Verification: Query JournalEntry collection
```

**Test 2: Modify Posted Entry**
```
Action: Try to edit posted journal entry
Expected: Should fail (immutable)
Verification: Status check prevents modification
```

**Test 3: Break Hash Chain**
```
Action: Manually modify entry in database
Expected: Verification fails
Verification: verifyLedgerChain() returns errors
```

---

## ❓ FREQUENTLY ASKED QUESTIONS

### Architecture Decisions

**Q: Why is ledger separate from business records?**
A: Financial integrity. Business records (invoices, expenses) can have complex states, but ledger is immutable truth. Reports trust only ledger.

**Q: Why hash-chain instead of simple audit log?**
A: Tamper detection. Hash-chain provides cryptographic proof that history hasn't been altered. Critical for financial compliance.

**Q: Why Decimal.js instead of native numbers?**
A: Precision. JavaScript numbers use floating-point (0.1 + 0.2 ≠ 0.3). Financial calculations need exact decimal arithmetic.

**Q: Why MongoDB transactions require replica set?**
A: MongoDB architecture. Transactions need distributed consensus, which replica sets provide. Single-node doesn't support transactions.

### Operational Questions

**Q: Can I delete a posted journal entry?**
A: No. Posted entries are immutable. Use void operation which creates reversing entry.

**Q: What happens if Redis is down?**
A: System continues without caching. Performance degrades but functionality intact. Graceful degradation implemented.

**Q: How to recover from ledger corruption?**
A: Restore from last known good backup. Run verify-integrity.js. Never manually edit ledger.

**Q: Can I change HMAC_SECRET?**
A: Not after entries exist. Would invalidate all hashes. Set once during initial setup.

### Integration Questions

**Q: How does InsightFlow integration work?**
A: InsightFlow queries ledger data for analytics. Read-only access. No write operations.

**Q: What data goes to Bucket?**
A: Processed financial reports and exports. Not raw ledger data.

**Q: How does Workflow trigger?**
A: Webhook endpoints. Events: invoice_sent, expense_approved, payment_received.

### Development Questions

**Q: How to add new account type?**
A: Add to ChartOfAccounts enum. Update report generation logic. Maintain double-entry rules.

**Q: How to add new TDS section?**
A: Add to TDSEntry.section enum. Add rate to getTDSRate(). Update Form 26Q generation.

**Q: How to modify invoice workflow?**
A: Update Invoice model status enum. Modify invoice.service.js. Ensure ledger posting logic intact.

---

## 🚨 KNOWN LIMITATIONS

### Technical Limitations

**1. Transaction Support**
- Requires MongoDB replica set
- Single-node development has degraded transaction handling
- Production MUST use replica set or Atlas

**2. OCR Accuracy**
- Receipt scanning accuracy ~85%
- Manual verification required
- Works best with clear, high-resolution images

**3. Redis Dependency**
- Optional but recommended
- Without Redis: slower report generation
- Cache invalidation manual if Redis unavailable

**4. Concurrent Modifications**
- Optimistic locking not implemented
- Last-write-wins on conflicts
- Consider implementing version field

### Business Limitations

**1. Multi-Currency**
- Not supported in v0.1
- All amounts in single currency (₹)
- Future enhancement required

**2. Multi-Company**
- Single company per deployment
- No tenant isolation
- Separate deployments needed for multiple companies

**3. Payroll**
- Basic TDS for salary (Section 192)
- Full payroll module not implemented
- Integration with external payroll system recommended

**4. Inventory**
- No inventory tracking
- Service-based business focus
- Product-based businesses need extension

### Compliance Limitations

**1. GST**
- GSTR-1 and GSTR-3B only
- GSTR-2A, GSTR-9 not implemented
- E-way bill not supported

**2. TDS**
- Form 26Q generation only
- Form 24Q (salary) basic support
- Form 27Q (non-residents) not supported

**3. Audit Trail**
- Hash-chain provides integrity
- Detailed user action logging basic
- Enhanced audit features needed for large enterprises

---

## 📋 HANDOVER CHECKLIST

### Day 1: Documentation Review
- [ ] Read this handover document completely
- [ ] Review DEEP_ARCHITECTURE_ANALYSIS.md
- [ ] Understand data flow diagrams
- [ ] Review API documentation in README.md

### Day 2: Environment Setup
- [ ] Clone repository successfully
- [ ] Setup development environment
- [ ] Run seed scripts
- [ ] Verify integrity checks pass
- [ ] Access frontend and backend

### Day 3: Code Walkthrough
- [ ] Review JournalEntry model (hash-chain)
- [ ] Review ledger.service.js (core logic)
- [ ] Review invoice.service.js (workflow)
- [ ] Review financialReports.service.js (reporting)
- [ ] Understand service dependencies

### Day 4: Testing
- [ ] Run all test suites
- [ ] Perform manual invoice flow test
- [ ] Verify ledger integrity
- [ ] Test GST filing generation
- [ ] Test TDS entry workflow

### Day 5: Deployment
- [ ] Deploy to staging environment
- [ ] Run health checks
- [ ] Verify all endpoints working
- [ ] Test backup and restore
- [ ] Document any issues

### Day 6: Operational Tasks
- [ ] Create test invoice
- [ ] Approve test expense
- [ ] Generate test report
- [ ] Verify data in database
- [ ] Confirm understanding of flows

### Day 7: Independence Verification
- [ ] Perform tasks without guidance
- [ ] Debug simulated issue
- [ ] Explain system to peer
- [ ] Answer FAQ questions
- [ ] Sign-off on handover

---

## 📞 ESCALATION CONTACTS

### Critical Issues (System Down)
- **Backend Owner:** Vinayak
- **Response Time:** 2 hours
- **Scope:** Database, API, Ledger failures

### Integration Issues
- **Integration Engineer:** Akash
- **Response Time:** 4 hours
- **Scope:** External system connectivity

### Frontend Issues
- **Frontend Owner:** Nikhil
- **Response Time:** 4 hours
- **Scope:** UI bugs, API consumption

### Business Logic Questions
- **Governance:** Founder
- **Response Time:** 24 hours
- **Scope:** Accounting rules, compliance

---

## ✅ HANDOVER SIGN-OFF

### Maintainer Certification

I certify that I can:
- [ ] Run the system in development environment
- [ ] Deploy the system to production
- [ ] Debug common issues independently
- [ ] Explain data flows to others
- [ ] Extend the system with new features
- [ ] Maintain ledger integrity
- [ ] Generate financial reports
- [ ] Handle GST and TDS workflows

**Maintainer Name:** _________________  
**Date:** _________________  
**Signature:** _________________

### Original Developer Sign-Off

I certify that:
- [ ] All documentation is complete
- [ ] System is reproducible
- [ ] No hidden dependencies
- [ ] Maintainer demonstrated competence
- [ ] Handover is successful

**Developer Name:** _________________  
**Date:** _________________  
**Signature:** _________________

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Status:** Ready for Handover
