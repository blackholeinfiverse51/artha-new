# ARTHA System Architecture

**Purpose:** Complete system architecture documentation for maintainer handover  
**Owner:** Backend Team (Vinayak Tiwari - Incoming Maintainer)  
**Status:** Production System v0.1

---

## 🎯 SYSTEM OVERVIEW

ARTHA is a **Ledger-Driven Financial Operating System** with cryptographic integrity verification. Every financial transaction flows through a tamper-proof ledger before appearing in reports.

### Core Principle
```
Business Event → Ledger Entry (Immutable) → Financial Reports (Derived)
```

**Critical Rule:** Reports NEVER read from business tables directly. All financial data comes from the ledger.

---

## 🏗️ BACKEND ARCHITECTURE

### Technology Stack

```
┌─────────────────────────────────────────┐
│         Express.js Application          │
│         (Node.js 18+ ES Modules)        │
└─────────────────┬───────────────────────┘
                  │
    ┌─────────────┼─────────────┐
    │             │             │
    ▼             ▼             ▼
┌────────┐  ┌──────────┐  ┌─────────┐
│MongoDB │  │  Redis   │  │External │
│Replica │  │  Cache   │  │  APIs   │
│  Set   │  │(Optional)│  │         │
└────────┘  └──────────┘  └─────────┘
```

### Directory Structure

```
backend/
├── src/
│   ├── config/           # Configuration modules
│   │   ├── database.js   # MongoDB connection + transactions
│   │   ├── redis.js      # Redis connection (graceful degradation)
│   │   ├── logger.js     # Winston logging
│   │   ├── security.js   # Security middleware
│   │   └── validation.js # Input validation rules
│   │
│   ├── models/           # Mongoose schemas (11 models)
│   │   ├── User.js
│   │   ├── ChartOfAccounts.js
│   │   ├── JournalEntry.js      # CORE: Hash-chain ledger
│   │   ├── AccountBalance.js
│   │   ├── Invoice.js
│   │   ├── Expense.js
│   │   ├── TDSEntry.js
│   │   ├── GSTReturn.js
│   │   ├── CompanySettings.js
│   │   ├── AuditLog.js
│   │   └── RLExperience.js
│   │
│   ├── services/         # Business logic (20+ services)
│   │   ├── ledger.service.js           # CORE: Ledger operations
│   │   ├── invoice.service.js          # Invoice lifecycle
│   │   ├── expense.service.js          # Expense workflow
│   │   ├── tds.service.js              # TDS management
│   │   ├── gstFiling.service.js        # GST filing
│   │   ├── financialReports.service.js # Report generation
│   │   ├── authService.js              # Authentication
│   │   ├── cache.service.js            # Redis caching
│   │   └── ...
│   │
│   ├── controllers/      # Request handlers (15+ controllers)
│   │   ├── ledger.controller.js
│   │   ├── invoice.controller.js
│   │   ├── expense.controller.js
│   │   └── ...
│   │
│   ├── routes/           # API routes
│   │   ├── index.js      # Route aggregator
│   │   ├── auth.routes.js
│   │   ├── ledger.routes.js
│   │   └── ...
│   │
│   ├── middleware/       # Express middleware
│   │   ├── auth.js       # JWT verification
│   │   ├── security.js   # Helmet, rate limiting
│   │   ├── validation.js # Input validation
│   │   └── ...
│   │
│   └── server.js         # Application entry point
│
├── scripts/              # Utility scripts
│   ├── seed.js           # Database seeding
│   ├── verify-integrity.js # Ledger verification
│   ├── backup-database.js  # Backup utility
│   └── ...
│
├── tests/                # Test suites
├── logs/                 # Application logs
├── uploads/              # File uploads
├── .env                  # Environment variables
├── package.json          # Dependencies
└── Dockerfile            # Container definition
```

### Request Flow

```
1. HTTP Request
   ↓
2. CORS Middleware (security.js)
   ↓
3. Rate Limiter (100 req/15min)
   ↓
4. Body Parser (JSON/URL-encoded)
   ↓
5. Input Sanitization
   ↓
6. JWT Authentication (auth.js)
   ↓
7. Route Handler (routes/*.js)
   ↓
8. Controller (controllers/*.js)
   ↓
9. Service Layer (services/*.js)
   ├─ Business Logic
   ├─ Database Operations
   └─ Cache Operations
   ↓
10. Response (JSON)
```

---

## 🗄️ DATABASE SCHEMA

### Core Relationships

```
User ──┬─── creates ──→ Invoice
       ├─── creates ──→ Expense
       ├─── creates ──→ JournalEntry
       └─── creates ──→ TDSEntry

ChartOfAccounts ──┬─── referenced by ──→ JournalEntry.lines
                  ├─── referenced by ──→ AccountBalance
                  └─── referenced by ──→ Expense

JournalEntry ──┬─── updates ──→ AccountBalance
               ├─── linked to ──→ Invoice (via reference)
               ├─── linked to ──→ Expense (via journalEntryId)
               └─── linked to ──→ TDSEntry (via journalEntryId)

Invoice ──┬─── has many ──→ payments[]
          └─── creates ──→ JournalEntry (on send/payment)

Expense ──┬─── has many ──→ receipts[]
          └─── creates ──→ JournalEntry (on record)
```

### Critical Schema: JournalEntry (Hash-Chain)

```javascript
{
  entryNumber: "JE-20250219-0001",
  date: Date,
  description: String,
  
  lines: [{
    account: ObjectId → ChartOfAccounts,
    debit: "0.00",    // String (Decimal.js)
    credit: "0.00",   // String (Decimal.js)
    description: String
  }],
  
  status: "draft" | "posted" | "voided",
  
  // Hash-chain fields (CRITICAL)
  prevHash: "abc123...",  // Links to previous entry
  hash: "def456...",      // HMAC-SHA256 of this entry
  chainPosition: 0,       // Sequential position
  hashTimestamp: Date,
  
  // Audit
  postedBy: ObjectId → User,
  postedAt: Date,
  auditTrail: [...]
}
```

### Indexes (Performance Critical)

```javascript
// JournalEntry
{ date: -1 }
{ status: 1, date: -1 }
{ 'lines.account': 1, date: -1 }
{ chainPosition: 1, status: 1 }
{ hash: 1, prevHash: 1 }

// Invoice
{ status: 1, dueDate: 1 }
{ customerName: 1, invoiceDate: -1 }
{ customerGSTIN: 1 }

// Expense
{ status: 1, date: -1 }
{ category: 1, date: -1 }

// TDSEntry
{ quarter: 1, financialYear: 1 }
{ 'deductee.pan': 1 }
```

---

## 🔐 LEDGER INTEGRITY (CRITICAL COMPONENT)

### Hash-Chain Architecture

**Purpose:** Cryptographic proof that ledger history is unaltered

**Implementation:** `backend/src/models/JournalEntry.js`

```javascript
// Hash Calculation
computeHash(entryData, prevHash) {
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
  return crypto.createHmac('sha256', HMAC_SECRET)
    .update(payload)
    .digest('hex');
}
```

### Chain Structure

```
Entry 0 (Genesis)
├─ prevHash: '0'
├─ hash: HMAC(entry0 + '0')
└─ chainPosition: 0
    ↓
Entry 1
├─ prevHash: hash of Entry 0
├─ hash: HMAC(entry1 + prevHash)
└─ chainPosition: 1
    ↓
Entry 2
├─ prevHash: hash of Entry 1
├─ hash: HMAC(entry2 + prevHash)
└─ chainPosition: 2
```

### Verification Process

**File:** `backend/src/services/ledger.service.js`

```javascript
verifyLedgerChain() {
  1. Fetch all posted entries (sorted by chainPosition)
  2. expectedPrevHash = '0'
  3. For each entry:
     a. Verify entry.prevHash === expectedPrevHash
     b. Recompute hash from entry data
     c. Verify computed === entry.hash
     d. expectedPrevHash = entry.hash
  4. Return { isValid, totalEntries, errors }
}
```

### Tamper Detection

**Scenario 1: Entry Modified**
- Hash recomputation fails
- Chain breaks at that position

**Scenario 2: Entry Deleted**
- Next entry's prevHash doesn't match
- Chain breaks

**Scenario 3: Entry Inserted**
- prevHash doesn't match previous entry
- Chain breaks

**Protection:**
- Posted entries are immutable (status check)
- Voiding creates reversing entry (preserves chain)
- HMAC_SECRET must NEVER change after entries exist

---

## 🔑 AUTHENTICATION & AUTHORIZATION

### JWT Flow

```
1. User Login
   POST /api/v1/auth/login
   ↓
2. Verify credentials (bcrypt)
   ↓
3. Generate tokens:
   - Access Token (15 min)
   - Refresh Token (7 days)
   ↓
4. Return tokens to client
   ↓
5. Client stores in localStorage
   ↓
6. Subsequent requests:
   Authorization: Bearer <access-token>
   ↓
7. Middleware verifies token
   ↓
8. Attach user to req.user
   ↓
9. Controller checks role
```

### Role-Based Access Control

```javascript
Roles:
- admin:      Full access
- accountant: Create/edit transactions, approve expenses
- viewer:     Read-only access

Implementation:
// middleware/auth.js
function requireRole(roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: 'Insufficient permissions' 
      });
    }
    next();
  };
}

// Usage in routes
router.post('/invoices', 
  authenticate, 
  requireRole(['admin', 'accountant']), 
  createInvoice
);
```

### Token Refresh

```
Access Token Expired (401)
   ↓
Client calls /api/v1/auth/refresh
   ↓
Verify refresh token
   ↓
Generate new access token
   ↓
Return new token
```

---

## 🔄 TRANSACTION MANAGEMENT

### MongoDB Transactions

**Requirement:** Replica set (production) or single-node with replica set mode (dev)

**Implementation:** `backend/src/config/database.js`

```javascript
export const withTransaction = async (callback) => {
  if (!transactionsAvailable) {
    // Graceful degradation
    return await callback(null);
  }
  
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const result = await callback(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};
```

### Usage Pattern

```javascript
// Invoice send operation
await withTransaction(async (session) => {
  // 1. Update invoice status
  invoice.status = 'sent';
  await invoice.save({ session });
  
  // 2. Create journal entry
  const entry = await ledgerService.createJournalEntry(...);
  
  // 3. Post journal entry
  await ledgerService.postJournalEntry(entry._id, userId);
  
  // 4. Update account balances
  await ledgerService.updateAccountBalances(entry.lines, session);
  
  // All or nothing - automatic rollback on error
});
```

---

## 📊 FRONTEND ARCHITECTURE

### Technology Stack

```
React 18 + Vite
├── State Management: Zustand
├── Data Fetching: @tanstack/react-query
├── Forms: React Hook Form + Zod
├── Routing: React Router v6
├── Charts: Recharts
├── Styling: Tailwind CSS
└── HTTP Client: Axios
```

### Directory Structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── common/       # Reusable components
│   │   └── layout/       # Layout components
│   │
│   ├── pages/            # Page components
│   │   ├── auth/         # Login, Register
│   │   ├── dashboard/    # Dashboard
│   │   ├── invoices/     # Invoice pages
│   │   ├── expenses/     # Expense pages
│   │   ├── accounting/   # Ledger, Accounts
│   │   ├── reports/      # Financial reports
│   │   ├── compliance/   # GST, TDS
│   │   └── settings/     # Settings
│   │
│   ├── services/
│   │   └── api.js        # Axios instance + interceptors
│   │
│   ├── store/
│   │   └── authStore.js  # Zustand auth store
│   │
│   ├── hooks/            # Custom React hooks
│   ├── utils/            # Utility functions
│   ├── App.jsx           # Root component
│   └── main.jsx          # Entry point
│
├── public/               # Static assets
├── .env                  # Environment variables
├── package.json
├── vite.config.js
└── Dockerfile
```

### Frontend-Backend Interaction

```
Component
   ↓
Custom Hook (useInvoices, useExpenses)
   ↓
React Query (useQuery, useMutation)
   ↓
API Service (services/api.js)
   ↓
Axios Request
   ↓
Backend API
   ↓
Response
   ↓
React Query Cache Update
   ↓
Component Re-render
```

### API Client Configuration

**File:** `frontend/src/services/api.js`

```javascript
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: { 'Content-Type': 'application/json' }
});

// Request interceptor (add token)
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor (handle errors)
api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
```

### State Management

**Auth Store:** `frontend/src/store/authStore.js`

```javascript
const useAuthStore = create((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  
  login: (user, token) => {
    localStorage.setItem('token', token);
    set({ user, token, isAuthenticated: true });
  },
  
  logout: () => {
    localStorage.removeItem('token');
    set({ user: null, token: null, isAuthenticated: false });
  },
  
  checkAuth: async () => {
    const token = localStorage.getItem('token');
    if (token) {
      // Verify token with backend
      const user = await verifyToken(token);
      set({ user, token, isAuthenticated: true });
    }
  }
}));
```

---

## 🔌 EXTERNAL INTEGRATIONS

### Integration Points

```
ARTHA
├── InsightFlow (Analytics)
│   └── Read-only access to ledger data
│
├── Workflow (Automation)
│   └── Webhook events on financial actions
│
├── Bucket (Storage)
│   └── Document storage (receipts, exports)
│
└── Core Platform (Central Hub)
    └── Bidirectional sync of financial state
```

### Integration Architecture

**File:** `backend/src/services/insightflow.service.js`

```javascript
class InsightFlowService {
  async queryFinancialData(query, context) {
    // Process query
    // Fetch from ledger
    // Return insights
  }
  
  async getLedgerSummary() {
    return await ledgerService.getLedgerSummary();
  }
}
```

**Security:**
- JWT authentication required
- Rate limiting applied
- HMAC signature verification for webhooks
- IP whitelisting for sensitive endpoints

---

## 🚀 DEPLOYMENT ARCHITECTURE

### Development

```
Docker Compose (docker-compose.dev.yml)
├── Backend Container
│   ├── Hot reload (nodemon)
│   ├── Port: 5000
│   └── Volume: ./backend:/app
│
└── Frontend Container
    ├── Vite dev server
    ├── Port: 5173
    └── Volume: ./frontend:/app
```

### Production

```
Docker Compose (docker-compose.prod.yml)
├── Backend Container
│   ├── Optimized build
│   ├── Health checks
│   ├── Non-root user
│   └── Resource limits
│
├── Frontend Container
│   ├── Nginx static serving
│   ├── Gzip compression
│   └── Security headers
│
├── MongoDB (External)
│   └── Atlas replica set
│
└── Redis (External)
    └── ElastiCache
```

### Environment Variables

**Backend (.env):**
```bash
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://...
REDIS_URL=redis://...
JWT_SECRET=<strong-secret>
HMAC_SECRET=<strong-secret>
JWT_EXPIRE=15m
REFRESH_TOKEN_EXPIRE=7d
```

**Frontend (.env):**
```bash
VITE_API_URL=https://api.artha.example.com/api/v1
```

---

## 📈 PERFORMANCE OPTIMIZATION

### Caching Strategy

**Redis Cache (5-minute TTL):**
- Ledger summary
- Invoice statistics
- Expense statistics
- Dashboard summary

**Cache Invalidation:**
- On journal entry posted
- On invoice sent/paid
- On expense recorded

### Database Optimization

**Indexes:** 20+ indexes on critical fields
**Aggregation:** MongoDB pipelines for reports
**Connection Pooling:** maxPoolSize: 50

### Response Time Targets

```
Health Check:     < 100ms
Authentication:   < 200ms
List Endpoints:   < 500ms
Report Generation: < 2s
Ledger Verification: < 5s
```

---

## 🔒 SECURITY ARCHITECTURE

### Layers

```
1. Network Layer
   ├── CORS (specific origins)
   ├── Rate Limiting (100 req/15min)
   └── Helmet (security headers)

2. Authentication Layer
   ├── JWT tokens
   ├── Bcrypt password hashing
   └── Token expiration

3. Authorization Layer
   ├── Role-based access control
   └── Resource ownership checks

4. Data Layer
   ├── Input validation (express-validator)
   ├── Input sanitization
   └── SQL injection prevention (Mongoose)

5. Audit Layer
   ├── Action logging
   ├── Hash-chain integrity
   └── Audit trail
```

### Security Best Practices

- ✅ No credentials in code
- ✅ Environment variables for secrets
- ✅ HTTPS in production
- ✅ Non-root Docker containers
- ✅ Regular dependency updates
- ✅ Input validation on all endpoints
- ✅ Rate limiting on auth endpoints
- ✅ Audit logging on critical operations

---

## 🎯 CRITICAL PATHS

### Path 1: Invoice to Revenue

```
1. Create Invoice (Draft)
   └─ No ledger impact

2. Send Invoice
   ├─ Invoice.status = 'sent'
   ├─ Create JournalEntry:
   │   DR Accounts Receivable (1100)
   │   CR Revenue (4000)
   │   CR GST Payable (2200)
   ├─ Post JournalEntry
   └─ Update AccountBalance

3. Record Payment
   ├─ Create JournalEntry:
   │   DR Cash/Bank (1010)
   │   CR Accounts Receivable (1100)
   ├─ Post JournalEntry
   ├─ Update AccountBalance
   └─ Invoice.status = 'paid'

4. Generate Reports
   └─ Read from JournalEntry (ledger)
```

### Path 2: Expense to P&L

```
1. Create Expense
   └─ Expense.status = 'pending'

2. Approve Expense
   └─ Expense.status = 'approved'

3. Record Expense
   ├─ Create JournalEntry:
   │   DR Expense Account (6xxx)
   │   CR Cash/Bank (1010)
   ├─ Post JournalEntry
   ├─ Update AccountBalance
   └─ Expense.status = 'recorded'

4. Generate P&L
   └─ Read Expense accounts from ledger
```

---

## 📝 MAINTAINER NOTES

### Critical Files (Must Understand)

1. `backend/src/models/JournalEntry.js` - Hash-chain implementation
2. `backend/src/services/ledger.service.js` - Core accounting logic
3. `backend/src/services/invoice.service.js` - Invoice workflow
4. `backend/src/services/financialReports.service.js` - Report generation
5. `backend/src/config/database.js` - Transaction handling

### Never Modify

- Posted journal entries (immutable)
- HMAC_SECRET after entries exist
- Hash calculation algorithm
- Double-entry validation logic

### Safe to Modify

- UI components
- Report formatting
- Cache TTL values
- Rate limit thresholds
- Non-critical endpoints

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Maintainer:** Vinayak Tiwari (Backend Owner)
