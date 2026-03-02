# ARTHA Frequently Asked Questions (FAQ)

**Purpose:** Document all design decisions, quirks, shortcuts, and assumptions  
**Owner:** All Maintainers  
**Critical:** Read before making any changes

---

## 🏗️ ARCHITECTURE DECISIONS

### Q: Why is the ledger separate from business records (Invoice, Expense)?

**A:** Financial integrity and audit requirements.

**Reasoning:**
- Business records have complex lifecycles (draft, sent, paid, cancelled)
- Ledger must be immutable once posted
- Reports need single source of truth
- Separation allows business logic changes without affecting accounting

**Example:**
```
Invoice can be cancelled → No ledger change
Ledger entry can be voided → Creates reversing entry
Reports always read from ledger → Always accurate
```

**Never:** Read financial reports from Invoice/Expense tables directly.

---

### Q: Why hash-chain instead of simple audit log?

**A:** Cryptographic proof of integrity, not just logging.

**Reasoning:**
- Audit logs can be modified
- Hash-chain provides tamper detection
- Each entry cryptographically linked to previous
- Any modification breaks the chain
- Required for financial compliance

**Trade-off:**
- More complex implementation
- HMAC_SECRET can NEVER change
- Posted entries are truly immutable

**Alternative Considered:** Simple timestamp + user logging
**Rejected Because:** No tamper detection, not compliance-ready

---

### Q: Why Decimal.js instead of native JavaScript numbers?

**A:** Floating-point precision errors in financial calculations.

**Problem:**
```javascript
0.1 + 0.2 === 0.3  // false in JavaScript!
0.1 + 0.2          // 0.30000000000000004
```

**Solution:**
```javascript
new Decimal('0.1').plus('0.2').toString()  // '0.3'
```

**Impact:**
- All amounts stored as strings in database
- Converted to Decimal for calculations
- Converted back to string for storage
- Reports show exact amounts

**Never:** Use parseFloat() or Number() for financial calculations.

---

### Q: Why MongoDB transactions require replica set?

**A:** MongoDB architecture limitation.

**Technical Reason:**
- Transactions need distributed consensus
- Replica sets provide consensus mechanism
- Single-node doesn't support transactions

**Solutions:**
- **Development:** Single-node with replica set mode
- **Production:** MongoDB Atlas (replica set by default)
- **Fallback:** Graceful degradation (no transactions)

**Code:**
```javascript
export const withTransaction = async (callback) => {
  if (!transactionsAvailable) {
    // Graceful degradation
    return await callback(null);
  }
  // Use transactions
};
```

---

### Q: Why Redis is optional?

**A:** Graceful degradation for simpler deployments.

**Reasoning:**
- Caching improves performance but isn't critical
- System works without Redis (slower reports)
- Reduces deployment complexity for small setups
- Production should use Redis

**Behavior:**
```javascript
// With Redis: Reports cached for 5 minutes
// Without Redis: Reports calculated every time
```

**Trade-off:** Performance vs. Simplicity

---

## 💾 DATABASE DECISIONS

### Q: Why are amounts stored as strings?

**A:** Precision and Decimal.js compatibility.

**Reasoning:**
- MongoDB doesn't have native Decimal type
- JavaScript numbers lose precision
- Strings preserve exact values
- Decimal.js works with strings

**Example:**
```javascript
// Database
{ amount: "123.45" }

// Code
const amt = new Decimal(record.amount);
const result = amt.times(1.18);  // Precise calculation
```

**Never:** Store amounts as Number type.

---

### Q: Why so many indexes?

**A:** Performance optimization for financial queries.

**Indexes Created:**
- JournalEntry: 8 indexes
- Invoice: 7 indexes
- Expense: 6 indexes
- TDSEntry: 8 indexes

**Reasoning:**
- Financial reports query large datasets
- Date range queries are common
- Account-based filtering frequent
- Status-based queries everywhere

**Trade-off:**
- Faster reads
- Slower writes (acceptable for financial data)
- More disk space

**Script:** `backend/scripts/create-indexes.js`

---

### Q: Why auto-generated entry numbers?

**A:** Consistency and uniqueness.

**Format:**
- Journal Entry: `JE-YYYYMMDD-XXXX`
- Invoice: `INV-YYYYMMDD-XXXX`
- Expense: `EXP-XXXXXX`
- TDS: `TDS-YYYYMMDD-XXXX`

**Reasoning:**
- Sortable by date
- Unique across system
- Human-readable
- Audit-friendly

**Implementation:** Pre-save hook in models

---

## 🔐 SECURITY DECISIONS

### Q: Why JWT with 15-minute expiry?

**A:** Balance between security and user experience.

**Reasoning:**
- Short expiry limits token theft impact
- Refresh token (7 days) for convenience
- Forces re-authentication periodically
- Industry standard practice

**Alternative Considered:** Session-based auth
**Rejected Because:** Doesn't scale horizontally, requires sticky sessions

---

### Q: Why bcrypt instead of argon2?

**A:** Maturity and ecosystem support.

**Reasoning:**
- bcrypt is battle-tested
- Wide library support
- Sufficient for our threat model
- Easier to audit

**Configuration:** 10 salt rounds (good balance)

**Alternative Considered:** argon2 (more secure)
**Rejected Because:** Less mature in Node.js ecosystem

---

### Q: Why rate limiting at 100 req/15min?

**A:** Prevent abuse while allowing normal usage.

**Reasoning:**
- Normal user: ~10-20 requests/minute
- 100/15min = ~6.67 req/min average
- Burst allowed (up to 100)
- Protects against brute force

**Auth Endpoints:** Stricter limit (10 req/15min)

**Adjustable:** See `backend/src/middleware/security.js`

---

## 🔄 WORKFLOW DECISIONS

### Q: Why three-step expense workflow (pending → approved → recorded)?

**A:** Separation of concerns and fraud prevention.

**Reasoning:**
- **Pending:** Employee submits
- **Approved:** Manager reviews
- **Recorded:** Accountant posts to ledger

**Benefits:**
- Prevents unauthorized expenses
- Audit trail of approvals
- Accounting separation

**Alternative Considered:** Two-step (pending → recorded)
**Rejected Because:** No management approval layer

---

### Q: Why can't draft invoices be deleted?

**A:** Audit trail requirement.

**Reasoning:**
- All financial documents must be traceable
- Deletion hides history
- Cancellation preserves audit trail

**Solution:** Cancel instead of delete
```javascript
invoice.status = 'cancelled';
invoice.notes += '\nCancelled: reason';
```

---

### Q: Why is voiding different from deleting?

**A:** Ledger immutability.

**Process:**
1. Mark original entry as voided
2. Create reversing entry
3. Both entries remain in ledger
4. Net effect is zero

**Reasoning:**
- Preserves audit trail
- Maintains hash-chain integrity
- Shows correction history

**Never:** Delete posted journal entries.

---

## 📊 REPORTING DECISIONS

### Q: Why do reports take 2-5 seconds to generate?

**A:** Real-time calculation from ledger.

**Process:**
1. Fetch all posted journal entries
2. Filter by date range
3. Calculate balances
4. Group by account type
5. Format response

**Trade-off:**
- Slower generation
- Always accurate
- No stale data

**Optimization:** Redis caching (5-minute TTL)

---

### Q: Why is Balance Sheet calculated, not stored?

**A:** Single source of truth principle.

**Reasoning:**
- Ledger is source of truth
- Balance Sheet is derived
- Storing creates sync issues
- Calculation ensures accuracy

**Performance:** Cached for 5 minutes

---

### Q: Why are aged receivables bucketed (0-30, 31-60, etc.)?

**A:** Industry standard for cash flow analysis.

**Buckets:**
- Current (not overdue)
- 1-30 days overdue
- 31-60 days overdue
- 61-90 days overdue
- 90+ days overdue

**Usage:** Identify collection issues early

---

## 🇮🇳 INDIA COMPLIANCE DECISIONS

### Q: Why separate CGST and SGST instead of combined GST?

**A:** Government filing requirement.

**Reasoning:**
- Intrastate: CGST (9%) + SGST (9%) = 18%
- Interstate: IGST (18%)
- Government requires separate reporting
- GSTR-1 and GSTR-3B need breakdown

**Calculation:**
```javascript
if (sameState) {
  cgst = taxAmount / 2;
  sgst = taxAmount / 2;
  igst = 0;
} else {
  cgst = 0;
  sgst = 0;
  igst = taxAmount;
}
```

---

### Q: Why TDS sections (194A, 194J, etc.)?

**A:** Indian Income Tax Act requirement.

**Sections:**
- 194A: Interest (10%)
- 194C: Contractor (2%)
- 194H: Commission (5%)
- 194I: Rent (10%)
- 194J: Professional (10%)
- 192: Salary (slab-based)
- 194Q: Purchase of goods (0.1%)

**Each section has different:**
- Rate
- Threshold
- Filing form
- Due date

---

### Q: Why quarterly TDS tracking?

**A:** Government filing schedule.

**Quarters:**
- Q1: Apr-Jun (due July 31)
- Q2: Jul-Sep (due Oct 31)
- Q3: Oct-Dec (due Jan 31)
- Q4: Jan-Mar (due May 31)

**Forms:**
- 24Q: Salary TDS
- 26Q: Non-salary TDS
- 27Q: Non-resident TDS

---

## 🐛 KNOWN QUIRKS

### Q: Why does the first request after restart take longer?

**A:** Cold start - database connection and cache warming.

**Timing:**
- First request: 2-3 seconds
- Subsequent requests: <500ms

**Reason:**
- MongoDB connection pool initialization
- Redis connection establishment
- First-time cache population

**Not a bug:** Expected behavior

---

### Q: Why do some endpoints return 503 when Redis is down?

**A:** Bug - should gracefully degrade.

**Expected:** Continue without cache
**Actual:** Some endpoints fail

**Workaround:** Restart backend service

**Fix Needed:** Improve error handling in cache.service.js

---

### Q: Why does ledger verification take 5+ seconds?

**A:** Cryptographic verification of entire chain.

**Process:**
1. Fetch all posted entries
2. Recompute hash for each
3. Verify chain linkage
4. Check double-entry balance

**Performance:**
- 100 entries: ~1 second
- 1000 entries: ~5 seconds
- 10000 entries: ~30 seconds

**Optimization Needed:** Incremental verification

---

### Q: Why can't I change HMAC_SECRET?

**A:** Would invalidate all existing hashes.

**Impact:**
- All journal entries would fail verification
- Ledger integrity would be broken
- System would be unusable

**Solution:** Set once during initial setup, NEVER change

**Recovery:** None - must restore from backup

---

## 🔧 SHORTCUTS TAKEN

### Q: Why is OCR accuracy only ~85%?

**A:** Using Tesseract.js (free, client-side).

**Limitations:**
- Works best with clear, high-resolution images
- Struggles with handwritten receipts
- No training for specific formats

**Improvement Path:**
- Use cloud OCR (Google Vision, AWS Textract)
- Train custom model
- Add receipt templates

**Current:** Good enough for MVP, manual verification required

---

### Q: Why no multi-currency support?

**A:** Scope limitation for v0.1.

**Current:** All amounts in single currency (₹)

**Needed for Multi-Currency:**
- Exchange rate management
- Currency conversion logic
- Multi-currency reports
- Historical rate tracking

**Planned:** v0.2

---

### Q: Why no inventory tracking?

**A:** Service-based business focus.

**Current:** Expense and revenue tracking only

**Needed for Inventory:**
- Stock management
- COGS calculation
- Inventory valuation
- Stock movement tracking

**Workaround:** Use expense categories for purchases

---

### Q: Why basic payroll support?

**A:** Complex domain, external integration preferred.

**Current:** TDS on salary (Section 192) only

**Full Payroll Needs:**
- Salary structure
- Deductions (PF, ESI)
- Attendance integration
- Payslip generation
- Form 16 generation

**Recommendation:** Integrate with external payroll system

---

## 🚀 PERFORMANCE CONSIDERATIONS

### Q: Why is pagination default 20 items?

**A:** Balance between data transfer and user experience.

**Reasoning:**
- Most users view first page only
- 20 items fit on screen without scrolling
- Reduces database load
- Faster response times

**Adjustable:** Query parameter `?limit=50`

---

### Q: Why 5-minute cache TTL?

**A:** Balance between freshness and performance.

**Reasoning:**
- Financial data changes infrequently
- 5 minutes is acceptable staleness
- Reduces database load significantly
- Cache invalidation on critical changes

**Adjustable:** See `backend/src/services/cache.service.js`

---

### Q: Why connection pool size of 50?

**A:** Handles concurrent requests without exhaustion.

**Calculation:**
- Expected concurrent users: 20-30
- Requests per user: 2-3 simultaneous
- Buffer: 50 connections

**Adjustable:** `backend/src/config/database.js`

---

## 🔮 FUTURE IMPROVEMENTS

### Q: What's missing for enterprise use?

**A:** Several features:

**Multi-Tenancy:**
- Separate data per company
- Tenant isolation
- Shared infrastructure

**Advanced Reporting:**
- Custom report builder
- Scheduled reports
- Email delivery

**Workflow Automation:**
- Approval workflows
- Notification system
- Integration webhooks

**Audit Features:**
- Detailed action logging
- User activity tracking
- Compliance reports

---

### Q: What's the scalability limit?

**A:** Current architecture:

**Vertical Scaling:**
- Single backend instance
- Handles ~100 concurrent users
- ~10,000 transactions/day

**Horizontal Scaling Needs:**
- Load balancer
- Multiple backend instances
- Shared Redis cache
- Database read replicas

**Bottleneck:** Single backend instance

---

## 📝 ASSUMPTIONS

### Q: What assumptions were made?

**A:** Key assumptions:

**Business Assumptions:**
- Single company per deployment
- Indian accounting standards
- Service-based business model
- Small to medium business size (<100 users)

**Technical Assumptions:**
- MongoDB replica set available
- Redis optional but recommended
- HTTPS in production
- Regular backups performed

**User Assumptions:**
- Basic accounting knowledge
- English language
- Modern browser (Chrome, Firefox, Safari)
- Stable internet connection

---

## 🆘 WHEN TO ASK FOR HELP

### Q: When should I contact original developer?

**A:** Only for these scenarios:

**Critical Issues:**
- Ledger integrity failure (hash-chain broken)
- Data corruption
- Security breach
- Production outage >4 hours

**Not for:**
- Feature requests (document in backlog)
- UI bugs (frontend team handles)
- Performance issues (check runbook first)
- Deployment questions (check deployment guide)

**Escalation Path:**
1. Check documentation
2. Check runbook
3. Ask team
4. Contact on-call engineer
5. Escalate to original developer (last resort)

---

## 📚 ADDITIONAL RESOURCES

### Q: Where can I learn more?

**A:** Documentation hierarchy:

1. **README.md** - Quick start and overview
2. **ARCHITECTURE.md** - System architecture
3. **DATA_FLOW.md** - Data flow details
4. **DEPLOYMENT_GUIDE.md** - Deployment instructions
5. **OPERATIONAL_RUNBOOK.md** - Day-to-day operations
6. **This FAQ** - Design decisions and quirks

**Code Documentation:**
- Inline comments in critical files
- JSDoc for complex functions
- README in each major directory

**External Resources:**
- MongoDB documentation
- Express.js guides
- React documentation
- Decimal.js API

---

**Document Version:** 1.0  
**Last Updated:** February 2025  
**Maintainer:** All Team Members
