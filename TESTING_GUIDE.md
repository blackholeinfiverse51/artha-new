# ARTHA Testing Guide

**Purpose:** Complete guide for testing ARTHA system  
**Owner:** All Maintainers  
**Critical:** Verify system integrity before deployment

---

## 🎯 TESTING PHILOSOPHY

**Test Pyramid:**
```
        /\
       /  \  E2E Tests (10%)
      /____\
     /      \  Integration Tests (30%)
    /________\
   /          \  Unit Tests (60%)
  /__________  \
```

**Testing Principles:**
1. Test critical paths first
2. Automate repetitive tests
3. Test with real data
4. Verify ledger integrity always
5. Document test scenarios

---

## 🚀 QUICK START

### **Run All Tests:**
```bash
# Backend tests
cd backend
npm test

# With coverage
npm run test:all

# Specific test suite
npm run test:ledger
npm run test:invoice
npm run test:expense
npm run test:gst
npm run test:tds
```

### **Manual System Test:**
```bash
# 1. Start services
docker-compose up -d

# 2. Seed database
cd backend
npm run seed

# 3. Verify integrity
npm run verify:integrity

# 4. Run integration tests
npm run test:integration

# 5. Manual UI testing
# Open http://localhost:5173
```

---

## 🧪 BACKEND TESTING

### **Unit Tests**

#### **Run Unit Tests:**
```bash
cd backend

# All unit tests
npm test

# Specific file
npm test tests/ledger-chain.test.js

# Watch mode
npm run test:watch

# With coverage
npm run test -- --coverage
```

#### **Test Structure:**
```javascript
// tests/ledger-chain.test.js
describe('Ledger Hash Chain', () => {
  beforeAll(async () => {
    // Setup: Connect to test database
    await connectDB();
  });

  afterAll(async () => {
    // Cleanup: Close connections
    await mongoose.connection.close();
  });

  beforeEach(async () => {
    // Reset: Clear test data
    await JournalEntry.deleteMany({});
  });

  test('should create entry with valid hash', async () => {
    // Test implementation
  });

  test('should link entries in chain', async () => {
    // Test implementation
  });

  test('should detect tampering', async () => {
    // Test implementation
  });
});
```

#### **Key Test Files:**
```
backend/tests/
├── ledger-chain.test.js       # Hash-chain integrity
├── invoice.test.js            # Invoice lifecycle
├── expense.test.js            # Expense workflow
├── gst-filing.test.js         # GST compliance
├── tds.test.js                # TDS management
├── auth.test.js               # Authentication
├── reports.test.js            # Financial reports
└── integration.test.js        # Full system tests
```

### **Integration Tests**

#### **Run Integration Tests:**
```bash
cd backend

# All integration tests
npm run test:integration

# Specific integration
npm run test:integration -- --grep "Invoice"

# With detailed output
npm run test:integration -- --verbose
```

#### **Test Scenarios:**

**1. Invoice to Ledger Flow:**
```bash
npm run test:invoice

# Tests:
# ✓ Create draft invoice
# ✓ Send invoice (creates journal entry)
# ✓ Verify journal entry posted
# ✓ Verify account balances updated
# ✓ Record payment
# ✓ Verify payment journal entry
# ✓ Verify invoice status updated
```

**2. Expense Workflow:**
```bash
npm run test:expense

# Tests:
# ✓ Create expense (pending)
# ✓ Approve expense
# ✓ Record expense (creates journal entry)
# ✓ Verify journal entry posted
# ✓ Verify account balances updated
```

**3. Ledger Integrity:**
```bash
npm run test:ledger

# Tests:
# ✓ Create multiple entries
# ✓ Verify hash chain
# ✓ Detect tampering
# ✓ Verify double-entry balance
# ✓ Test voiding entries
```

**4. GST Filing:**
```bash
npm run test:gst

# Tests:
# ✓ Calculate GST on invoice
# ✓ Generate GSTR-1 packet
# ✓ Generate GSTR-3B packet
# ✓ Verify B2B/B2C categorization
# ✓ Export filing data
```

**5. TDS Management:**
```bash
npm run test:tds

# Tests:
# ✓ Create TDS entry
# ✓ Calculate TDS amount
# ✓ Record deduction (creates journal entry)
# ✓ Record challan
# ✓ Generate Form 26Q
```

### **API Testing with curl**

#### **Authentication:**
```bash
# Register user
curl -X POST http://localhost:5000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test@123",
    "name": "Test User"
  }'

# Login
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test@123"
  }'

# Save token from response
TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

#### **Invoice Operations:**
```bash
# Create invoice
curl -X POST http://localhost:5000/api/v1/invoices \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "invoiceDate": "2025-02-19",
    "dueDate": "2025-03-19",
    "customerName": "Test Customer",
    "customerEmail": "customer@example.com",
    "items": [{
      "description": "Test Service",
      "quantity": 1,
      "unitPrice": "1000.00",
      "amount": "1000.00",
      "taxRate": 18
    }],
    "subtotal": "1000.00",
    "taxAmount": "180.00",
    "totalAmount": "1180.00"
  }'

# Send invoice (creates journal entry)
curl -X POST http://localhost:5000/api/v1/invoices/{id}/send \
  -H "Authorization: Bearer $TOKEN"

# Record payment
curl -X POST http://localhost:5000/api/v1/invoices/{id}/payment \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "1180.00",
    "paymentMethod": "bank_transfer",
    "paymentDate": "2025-02-20",
    "reference": "TXN-123"
  }'
```

#### **Ledger Operations:**
```bash
# Get journal entries
curl http://localhost:5000/api/v1/ledger/entries \
  -H "Authorization: Bearer $TOKEN"

# Verify chain integrity
curl http://localhost:5000/api/v1/ledger/verify-chain \
  -H "Authorization: Bearer $TOKEN"

# Get account balances
curl http://localhost:5000/api/v1/accounts/balances \
  -H "Authorization: Bearer $TOKEN"
```

#### **Reports:**
```bash
# Profit & Loss
curl "http://localhost:5000/api/v1/reports/profit-loss?startDate=2025-01-01&endDate=2025-12-31" \
  -H "Authorization: Bearer $TOKEN"

# Balance Sheet
curl "http://localhost:5000/api/v1/reports/balance-sheet?asOfDate=2025-12-31" \
  -H "Authorization: Bearer $TOKEN"

# Trial Balance
curl "http://localhost:5000/api/v1/reports/trial-balance?asOfDate=2025-12-31" \
  -H "Authorization: Bearer $TOKEN"
```

---

## 🎨 FRONTEND TESTING

### **Manual UI Testing**

#### **Test Checklist:**

**1. Authentication Flow:**
```
□ Register new user
□ Login with valid credentials
□ Login with invalid credentials (should fail)
□ Logout
□ Token refresh on expiry
□ Protected route redirect
```

**2. Dashboard:**
```
□ View KPIs (revenue, expenses, net income)
□ View revenue vs expenses chart
□ View expense breakdown chart
□ View recent journal entries
□ All numbers match backend data
```

**3. Invoice Management:**
```
□ Create draft invoice
□ View invoice list
□ Send invoice (check journal entry created)
□ Record payment
□ View invoice details
□ Cancel invoice
□ Filter invoices by status
□ Search invoices
```

**4. Expense Management:**
```
□ Create expense
□ Upload receipt
□ OCR extraction (if available)
□ Approve expense
□ Record expense (check journal entry created)
□ Reject expense
□ Filter expenses by status
□ View expense details
```

**5. Accounting:**
```
□ View chart of accounts
□ View journal entries
□ Create manual journal entry
□ Post journal entry
□ Verify ledger integrity
□ View account balances
```

**6. Reports:**
```
□ Generate Profit & Loss
□ Generate Balance Sheet
□ Generate Cash Flow
□ Generate Trial Balance
□ Generate Aged Receivables
□ Export reports (CSV/PDF)
□ Filter by date range
```

**7. Compliance:**
```
□ View GST dashboard
□ Generate GSTR-1
□ Generate GSTR-3B
□ Export GST filing packet
□ View TDS dashboard
□ Create TDS entry
□ Record TDS deduction
□ Generate Form 26Q
```

### **Browser Testing:**
```
□ Chrome (latest)
□ Firefox (latest)
□ Safari (latest)
□ Edge (latest)
□ Mobile responsive
```

### **Accessibility Testing:**
```
□ Keyboard navigation
□ Screen reader compatibility
□ Color contrast
□ Focus indicators
□ ARIA labels
```

---

## 🔍 LEDGER INTEGRITY VERIFICATION

### **Automated Verification:**
```bash
cd backend

# Run integrity check
npm run verify:integrity

# Or directly
node scripts/verify-integrity.js
```

### **Expected Output:**
```
🔍 ARTHA Ledger Integrity Verification
=====================================

✓ Database connected
✓ Found 150 posted journal entries

Checking Ledger Integrity...
✓ Entry 0: JE-20250101-0001 [Valid]
✓ Entry 1: JE-20250102-0001 [Valid]
✓ Entry 2: JE-20250103-0001 [Valid]
...
✓ Entry 149: JE-20250219-0001 [Valid]

Hash Chain Verification:
✓ All entries have valid hashes
✓ Chain linkage intact
✓ No tampering detected

Double-Entry Verification:
✓ All entries balanced (debits = credits)

Account Balance Verification:
✓ All account balances match journal entries

Report Verification:
✓ Balance Sheet balanced
✓ Trial Balance balanced

=====================================
✅ LEDGER INTEGRITY: VERIFIED
Total Entries: 150
Chain Length: 150
Status: HEALTHY
=====================================
```

### **Manual Verification:**
```bash
# 1. Check hash chain
mongo artha
> db.journalentries.find({status: 'posted'}).sort({chainPosition: 1}).forEach(entry => {
    print(`Position ${entry.chainPosition}: ${entry.entryNumber}`);
    print(`  Hash: ${entry.hash}`);
    print(`  PrevHash: ${entry.prevHash}`);
  });

# 2. Verify double-entry
> db.journalentries.find({status: 'posted'}).forEach(entry => {
    let debits = 0, credits = 0;
    entry.lines.forEach(line => {
      debits += parseFloat(line.debit || 0);
      credits += parseFloat(line.credit || 0);
    });
    if (Math.abs(debits - credits) > 0.01) {
      print(`❌ Unbalanced: ${entry.entryNumber}`);
    }
  });

# 3. Check account balances
> db.accountbalances.find().forEach(balance => {
    print(`${balance.account}: ${balance.balance}`);
  });
```

---

## 📊 PERFORMANCE TESTING

### **Load Testing:**
```bash
# Install Apache Bench
sudo apt-get install apache2-utils  # Linux
brew install ab  # macOS

# Test authentication endpoint
ab -n 1000 -c 10 -p login.json -T application/json \
  http://localhost:5000/api/v1/auth/login

# Test report generation
ab -n 100 -c 5 -H "Authorization: Bearer $TOKEN" \
  "http://localhost:5000/api/v1/reports/profit-loss?startDate=2025-01-01&endDate=2025-12-31"

# Test invoice creation
ab -n 500 -c 10 -p invoice.json -T application/json \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:5000/api/v1/invoices
```

### **Performance Benchmarks:**
```
Endpoint                    Target      Acceptable
-------------------------------------------------
Health Check                < 100ms     < 200ms
Authentication              < 200ms     < 500ms
List Invoices (20)          < 300ms     < 1s
Create Invoice              < 500ms     < 1s
Report Generation           < 2s        < 5s
Ledger Verification         < 5s        < 10s
```

### **Database Performance:**
```bash
# Enable profiling
mongo artha
> db.setProfilingLevel(2)

# Run operations
# ...

# Check slow queries
> db.system.profile.find({millis: {$gt: 100}}).sort({millis: -1}).limit(10)

# Analyze query
> db.journalentries.find({status: 'posted'}).explain("executionStats")
```

---

## 🔐 SECURITY TESTING

### **Authentication Testing:**
```bash
# Test without token (should fail)
curl http://localhost:5000/api/v1/invoices

# Test with invalid token (should fail)
curl -H "Authorization: Bearer invalid_token" \
  http://localhost:5000/api/v1/invoices

# Test with expired token (should fail)
curl -H "Authorization: Bearer expired_token" \
  http://localhost:5000/api/v1/invoices

# Test token refresh
curl -X POST http://localhost:5000/api/v1/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken": "refresh_token"}'
```

### **Authorization Testing:**
```bash
# Test role-based access
# Login as viewer
TOKEN_VIEWER="..."

# Try to create invoice (should fail)
curl -X POST http://localhost:5000/api/v1/invoices \
  -H "Authorization: Bearer $TOKEN_VIEWER" \
  -H "Content-Type: application/json" \
  -d '{...}'

# Try to view invoices (should succeed)
curl http://localhost:5000/api/v1/invoices \
  -H "Authorization: Bearer $TOKEN_VIEWER"
```

### **Input Validation Testing:**
```bash
# Test SQL injection (should be prevented)
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com OR 1=1", "password": "anything"}'

# Test XSS (should be sanitized)
curl -X POST http://localhost:5000/api/v1/invoices \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"customerName": "<script>alert(1)</script>"}'

# Test invalid data types
curl -X POST http://localhost:5000/api/v1/invoices \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"totalAmount": "not_a_number"}'
```

### **Rate Limiting Testing:**
```bash
# Test rate limit (should block after 100 requests)
for i in {1..110}; do
  curl http://localhost:5000/api/v1/invoices \
    -H "Authorization: Bearer $TOKEN"
  echo "Request $i"
done

# Should see 429 Too Many Requests after 100
```

---

## 🧩 INTEGRATION TESTING

### **InsightFlow Integration:**
```bash
# Test query endpoint
curl -X POST http://localhost:5000/api/v1/insightflow/query \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query": "What was my revenue last month?"}'

# Test ledger summary
curl http://localhost:5000/api/v1/insightflow/ledger-summary \
  -H "Authorization: Bearer $TOKEN"
```

### **File Upload Testing:**
```bash
# Test receipt upload
curl -X POST http://localhost:5000/api/v1/expenses/ocr \
  -H "Authorization: Bearer $TOKEN" \
  -F "receipt=@test-receipt.jpg"

# Test invalid file type
curl -X POST http://localhost:5000/api/v1/expenses/ocr \
  -H "Authorization: Bearer $TOKEN" \
  -F "receipt=@test.exe"

# Test large file (should fail if > 10MB)
curl -X POST http://localhost:5000/api/v1/expenses/ocr \
  -H "Authorization: Bearer $TOKEN" \
  -F "receipt=@large-file.jpg"
```

---

## 📝 TEST DATA MANAGEMENT

### **Seed Test Data:**
```bash
cd backend

# Seed database with sample data
npm run seed

# Seed TDS data
npm run seed:tds

# Verify seed data
npm run verify:seed
```

### **Reset Test Data:**
```bash
# Drop test database
mongo artha_test
> db.dropDatabase()

# Re-seed
npm run seed
```

### **Create Custom Test Data:**
```javascript
// backend/scripts/create-test-data.js
import mongoose from 'mongoose';
import Invoice from '../src/models/Invoice.js';
import Expense from '../src/models/Expense.js';

async function createTestData() {
  // Create 10 invoices
  for (let i = 0; i < 10; i++) {
    await Invoice.create({
      customerName: `Customer ${i}`,
      customerEmail: `customer${i}@example.com`,
      invoiceDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      items: [{
        description: `Service ${i}`,
        quantity: 1,
        unitPrice: '1000.00',
        amount: '1000.00',
        taxRate: 18
      }],
      subtotal: '1000.00',
      taxAmount: '180.00',
      totalAmount: '1180.00',
      createdBy: userId
    });
  }

  // Create 10 expenses
  for (let i = 0; i < 10; i++) {
    await Expense.create({
      date: new Date(),
      vendor: `Vendor ${i}`,
      description: `Expense ${i}`,
      category: 'supplies',
      amount: '500.00',
      taxAmount: '90.00',
      totalAmount: '590.00',
      paymentMethod: 'credit_card',
      submittedBy: userId
    });
  }
}

createTestData();
```

---

## 🎯 TEST COVERAGE

### **Generate Coverage Report:**
```bash
cd backend

# Run tests with coverage
npm run test -- --coverage

# View coverage report
open coverage/lcov-report/index.html
```

### **Coverage Targets:**
```
Statement Coverage:   > 80%
Branch Coverage:      > 75%
Function Coverage:    > 80%
Line Coverage:        > 80%
```

### **Critical Paths (Must be 100%):**
- Ledger hash-chain calculation
- Double-entry validation
- Journal entry posting
- Account balance updates
- Authentication/authorization

---

## 📋 PRE-DEPLOYMENT CHECKLIST

### **Before Deploying to Production:**
```
□ All tests passing
□ Ledger integrity verified
□ No console errors in frontend
□ Environment variables configured
□ Database backup created
□ Redis configured (production)
□ MongoDB replica set configured
□ SSL certificates installed
□ Health checks passing
□ Performance benchmarks met
□ Security scan completed
□ Documentation updated
□ Rollback plan prepared
```

### **Smoke Test After Deployment:**
```bash
# 1. Health check
curl https://your-domain.com/health

# 2. Login
curl -X POST https://your-domain.com/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"password"}'

# 3. Create invoice
# 4. Generate report
# 5. Verify ledger integrity
```

---

## 🆘 WHEN TESTS FAIL

### **Debugging Failed Tests:**
```bash
# Run single test with verbose output
npm test -- --verbose tests/ledger-chain.test.js

# Run with debugger
node --inspect-brk node_modules/.bin/jest tests/ledger-chain.test.js

# Check test logs
cat backend/logs/test.log

# Reset test database
mongo artha_test
> db.dropDatabase()
```

### **Common Test Failures:**
1. **Database connection timeout**
   - Check MongoDB is running
   - Verify connection string

2. **Hash verification failed**
   - Check HMAC_SECRET is set
   - Verify test data is clean

3. **Transaction not supported**
   - Check MongoDB replica set configured
   - Use test database with replica set

4. **Timeout errors**
   - Increase test timeout
   - Check for infinite loops
   - Verify async/await usage

---

## 📚 ADDITIONAL RESOURCES

- **Jest Documentation:** https://jestjs.io/docs/getting-started
- **Supertest Documentation:** https://github.com/visionmedia/supertest
- **MongoDB Testing:** https://mongoosejs.com/docs/jest.html
- **API Testing:** https://www.postman.com/

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Owner:** All Maintainers  
**Status:** Production Ready
