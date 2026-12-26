import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createMyBill,
  getMyBills,
  getMyProducts,
  getMyStore,
  voidMyBill,
} from '../../api/vendor.js';
import { Card } from '../../components/ui/Card.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatPaise } from '../../utils/money.js';
import { useAuth } from '../auth/AuthContext.jsx';

const TAX_RATES = [0, 5, 12, 18];
const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
];

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bill-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadBillsCsv(bills, slug) {
  const headers = [
    'Invoice #',
    'Date',
    'Customer',
    'Phone',
    'Payment',
    'Status',
    'Subtotal (INR)',
    'Discount (INR)',
    'Tax (INR)',
    'Total (INR)',
    'Items',
  ];
  const rows = bills.map((bill) => {
    const itemsText = bill.items.map((item) => `${item.name} x${item.qty}`).join('; ');
    return [
      bill.invoiceNumber,
      new Date(bill.createdAt).toLocaleString('en-IN'),
      bill.customerName || 'Walk-in',
      bill.customerPhone || '',
      bill.paymentMethod.toUpperCase(),
      bill.status,
      (bill.subtotalPaise / 100).toFixed(2),
      (bill.discountPaise / 100).toFixed(2),
      (bill.taxPaise / 100).toFixed(2),
      (bill.totalPaise / 100).toFixed(2),
      itemsText,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}-offline-bills.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function VendorBillingPage() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState({
    totalBills: 0,
    paidRevenuePaise: 0,
    todayRevenuePaise: 0,
    byPaymentMethod: { cash: 0, upi: 0, card: 0 },
  });
  const [activeTab, setActiveTab] = useState('pos');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Catalog picker state
  const [productQuery, setProductQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(true);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customItem, setCustomItem] = useState({ name: '', priceRupees: '', qty: '1' });

  // Active bill register state
  const [billItems, setBillItems] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [discountRupees, setDiscountRupees] = useState('');
  const [taxRatePercent, setTaxRatePercent] = useState(0);
  const [cashTenderedRupees, setCashTenderedRupees] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingKey, setPendingKey] = useState(makeIdempotencyKey);

  // Receipt modal state
  const [receiptBill, setReceiptBill] = useState(null);

  // History filter state
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historyPayment, setHistoryPayment] = useState('all');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [storeRes, productsRes, billsRes] = await Promise.allSettled([
        getMyStore(),
        getMyProducts(),
        getMyBills(),
      ]);

      if (storeRes.status === 'rejected') {
        throw storeRes.reason;
      }

      const nextStore = storeRes.value?.store || null;
      setStore(nextStore);

      if (nextStore && productsRes.status === 'fulfilled') {
        setProducts(productsRes.value?.products || []);
      }
      if (nextStore && billsRes.status === 'fulfilled') {
        setBills(billsRes.value?.bills || []);
        if (billsRes.value?.summary) setSummary(billsRes.value.summary);
      }
    } catch (err) {
      setError(err.message || 'Could not load offline billing.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshDataSilently = useCallback(async () => {
    const [productsRes, billsRes] = await Promise.allSettled([getMyProducts(), getMyBills()]);
    if (productsRes.status === 'fulfilled') {
      setProducts(productsRes.value?.products || []);
    }
    if (billsRes.status === 'fulfilled') {
      setBills(billsRes.value?.bills || []);
      if (billsRes.value?.summary) setSummary(billsRes.value.summary);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'vendor') {
      setLoading(false);
      return;
    }
    loadAll();
  }, [authLoading, user, loadAll]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (inStockOnly && p.available <= 0) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, productQuery, inStockOnly]);

  const filteredBills = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return bills.filter((bill) => {
      if (historyStatus !== 'all' && bill.status !== historyStatus) return false;
      if (historyPayment !== 'all' && bill.paymentMethod !== historyPayment) return false;
      if (q) {
        const hay =
          `${bill.invoiceNumber} ${bill.customerName} ${bill.customerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bills, historyQuery, historyStatus, historyPayment]);

  function addCatalogItem(product) {
    if (product.available <= 0) return;
    setError(null);
    setBillItems((prev) => {
      const existing = prev.find((item) => !item.isCustom && item.productId === product.id);
      if (existing) {
        if (existing.qty >= product.available) {
          setError(`Only ${product.available} unreserved unit(s) available for "${product.name}".`);
          return prev;
        }
        return prev.map((item) =>
          !item.isCustom && item.productId === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
        {
          key: `prod:${product.id}`,
          productId: product.id,
          name: product.name,
          pricePaise: product.pricePaise,
          qty: 1,
          maxQty: product.available,
          isCustom: false,
        },
      ];
    });
  }

  function handleAddCustomItem(e) {
    e.preventDefault();
    setError(null);
    const name = customItem.name.trim();
    const rupees = Number(customItem.priceRupees);
    const qty = Number(customItem.qty);
    if (name.length < 2) {
      setError('Custom item name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(rupees) || rupees <= 0) {
      setError('Enter a valid price for the custom item.');
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Quantity must be at least 1.');
      return;
    }
    const pricePaise = Math.round(rupees * 100);
    setBillItems((prev) => [
      ...prev,
      {
        key: `custom:${Date.now()}:${Math.random().toString(16).slice(2)}`,
        productId: null,
        name,
        pricePaise,
        qty,
        maxQty: 999,
        isCustom: true,
      },
    ]);
    setCustomItem({ name: '', priceRupees: '', qty: '1' });
    setShowCustomForm(false);
  }

  function updateBillItemQty(key, delta) {
    setError(null);
    setBillItems((prev) =>
      prev
        .map((item) => {
          if (item.key !== key) return item;
          const nextQty = item.qty + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.maxQty) {
            setError(`Only ${item.maxQty} available for "${item.name}".`);
            return item;
          }
          return { ...item, qty: nextQty };
        })
        .filter(Boolean)
    );
  }

  function removeBillItem(key) {
    setBillItems((prev) => prev.filter((item) => item.key !== key));
  }

  function clearRegister() {
    setBillItems([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountRupees('');
    setTaxRatePercent(0);
    setCashTenderedRupees('');
    setNotes('');
    setPaymentMethod('cash');
    setPendingKey(makeIdempotencyKey());
  }

  // Live totals (server recomputes authoritatively in integer paise)
  const subtotalPaise = billItems.reduce((sum, item) => sum + item.pricePaise * item.qty, 0);
  const parsedDiscountRupees = Number(discountRupees || 0);
  const discountPaise =
    Number.isFinite(parsedDiscountRupees) && parsedDiscountRupees > 0
      ? Math.round(parsedDiscountRupees * 100)
      : 0;
  const taxablePaise = Math.max(0, subtotalPaise - discountPaise);
  const taxPaise = Math.round((taxablePaise * taxRatePercent) / 100);
  const totalPaise = taxablePaise + taxPaise;

  const parsedCashRupees = Number(cashTenderedRupees || 0);
  const hasCashTendered =
    paymentMethod === 'cash' &&
    cashTenderedRupees !== '' &&
    Number.isFinite(parsedCashRupees) &&
    parsedCashRupees >= 0;
  const amountTenderedPaise = hasCashTendered ? Math.round(parsedCashRupees * 100) : null;
  const changePaise =
    amountTenderedPaise != null ? Math.max(0, amountTenderedPaise - totalPaise) : 0;

  async function handleGenerateBill(e) {
    e.preventDefault();
    if (billItems.length === 0) {
      setError('Add at least one item to generate a bill.');
      return;
    }
    if (discountPaise > subtotalPaise) {
      setError('Discount cannot exceed subtotal.');
      return;
    }
    if (amountTenderedPaise != null && amountTenderedPaise < totalPaise) {
      setError('Cash received is less than the grand total.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const payload = {
        items: billItems.map((item) =>
          item.isCustom
            ? { productId: null, name: item.name, pricePaise: item.pricePaise, qty: item.qty }
            : { productId: item.productId, qty: item.qty }
        ),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        paymentMethod,
        discountPaise,
        taxRatePercent,
        amountTenderedPaise,
        notes: notes.trim(),
      };

      const res = await createMyBill(payload, pendingKey);
      const createdBill = res.bill;
      setReceiptBill(createdBill);
      setNotice(`Bill ${createdBill.invoiceNumber} generated and stock updated.`);
      clearRegister();
      await refreshDataSilently();
    } catch (err) {
      setError(err.message || 'Could not generate bill.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVoidBill(bill) {
    if (
      !window.confirm(
        `Void bill ${bill.invoiceNumber}? Catalog item quantities will be restored to stock.`
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const res = await voidMyBill(bill.id);
      if (receiptBill?.id === bill.id) setReceiptBill(res.bill);
      setNotice(`Voided ${bill.invoiceNumber} and restored stock.`);
      await refreshDataSilently();
    } catch (err) {
      setError(err.message || 'Could not void bill.');
    }
  }

  if (!authLoading && (!user || user.role !== 'vendor')) {
    return (
      <Card className="state-card">
        <p className="card-title">Vendor access required.</p>
        <p className="muted-copy">Sign in with a vendor account to open offline billing.</p>
        <div className="actions-row">
          <Link to="/login" className="btn btn--primary btn--link">
            Sign in
          </Link>
        </div>
      </Card>
    );
  }

  if (loading) {
    return <div className="skeleton skeleton-hero" aria-label="Loading offline billing" />;
  }

  if (!store) {
    return (
      <Card className="state-card">
        <p className="card-title">Create your store first.</p>
        <p className="muted-copy">Set up your stall profile before issuing offline bills.</p>
        <div className="actions-row">
          <Link to="/vendor" className="btn btn--primary btn--link">
            Go to Vendor Dashboard
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="vendor-shell pos-page">
      <section className="stack-sm">
        <div className="section-header">
          <div>
            <p className="section-label">Offline Store Billing · POS</p>
            <h1 className="vendor-headline">{store.name}</h1>
            <p className="mono-meta">
              @{store.slug} · Walk-in bills deduct unreserved stock atomically
            </p>
          </div>
          <div className="actions-inline">
            <Link to="/vendor" className="btn btn--outline btn--sm">
              ← Dashboard
            </Link>
            <button
              type="button"
              className={`btn btn--sm ${activeTab === 'pos' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setActiveTab('pos')}
            >
              New Bill (POS)
            </button>
            <button
              type="button"
              className={`btn btn--sm ${activeTab === 'history' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setActiveTab('history')}
            >
              Bill History ({bills.length})
            </button>
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}
        {notice && <p className="mono-meta stock-ok">{notice}</p>}
      </section>

      <section className="bento-grid vendor-bento">
        <StatCard
          variant="dark"
          className="span-3 vendor-stat"
          label="Today Offline"
          value={formatPaise(summary.todayRevenuePaise)}
          context="walk-in sales today"
        />
        <StatCard
          variant="mint"
          className="span-3 vendor-stat"
          label="Total Offline"
          value={formatPaise(summary.paidRevenuePaise)}
          context={`${summary.totalBills} paid bill(s)`}
        />
        <StatCard
          variant="white"
          className="span-3 vendor-stat"
          label="Cash / UPI"
          value={formatPaise(summary.byPaymentMethod.cash)}
          context={`UPI: ${formatPaise(summary.byPaymentMethod.upi)}`}
        />
        <StatCard
          variant="yellow"
          className="span-3 vendor-stat"
          label="Card Sales"
          value={formatPaise(summary.byPaymentMethod.card)}
          context="settled at counter"
        />
      </section>

      {activeTab === 'pos' && (
        <section className="pos-layout">
          <div className="stack-md">
            <Card className="stack-sm vendor-card">
              <div className="pos-toolbar">
                <input
                  type="search"
                  className="text-input pos-search"
                  placeholder="Search store products..."
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                />
                <label className="pos-toggle mono-meta">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                  />
                  In stock only
                </label>
                <Button
                  type="button"
                  variant="outline"
                  className="btn--sm"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                >
                  {showCustomForm ? 'Close custom' : '+ Custom item'}
                </Button>
              </div>

              {showCustomForm && (
                <form className="pos-custom-form" onSubmit={handleAddCustomItem}>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Item or service name (e.g. Gift wrap)"
                    required
                    minLength={2}
                    value={customItem.name}
                    onChange={(e) => setCustomItem({ ...customItem, name: e.target.value })}
                  />
                  <input
                    type="number"
                    className="text-input"
                    placeholder="Price (₹)"
                    required
                    min="0.01"
                    step="0.01"
                    value={customItem.priceRupees}
                    onChange={(e) => setCustomItem({ ...customItem, priceRupees: e.target.value })}
                  />
                  <input
                    type="number"
                    className="text-input"
                    placeholder="Qty"
                    required
                    min="1"
                    step="1"
                    value={customItem.qty}
                    onChange={(e) => setCustomItem({ ...customItem, qty: e.target.value })}
                  />
                  <Button type="submit" className="btn--sm">
                    Add
                  </Button>
                </form>
              )}

              {filteredProducts.length === 0 ? (
                <p className="muted-copy">
                  No matching products. Use &ldquo;+ Custom item&rdquo; for walk-in charges.
                </p>
              ) : (
                <div className="pos-product-grid">
                  {filteredProducts.map((product) => {
                    const inBill = billItems.find((i) => !i.isCustom && i.productId === product.id);
                    const disabled = product.available <= 0;
                    return (
                      <button
                        key={product.id}
                        type="button"
                        disabled={disabled}
                        className={`pos-product-tile ${inBill ? 'pos-product-tile--selected' : ''}`}
                        onClick={() => addCatalogItem(product)}
                      >
                        <div className="pos-tile-media">
                          {product.imageUrl ? (
                            <img src={product.imageUrl} alt="" loading="lazy" />
                          ) : (
                            <span className="mono-meta">NO IMG</span>
                          )}
                          {inBill && <span className="pos-tile-badge">×{inBill.qty}</span>}
                        </div>
                        <div className="pos-tile-body">
                          <span className="pos-tile-name">{product.name}</span>
                          <div className="pos-tile-meta">
                            <strong>{formatPaise(product.pricePaise)}</strong>
                            <span
                              className={`mono-meta ${product.available <= 3 ? 'stock-low' : 'stock-ok'}`}
                            >
                              {product.available} avail
                              {product.reserved > 0 ? ` (${product.reserved} held)` : ''}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <aside className="pos-register-wrap">
            <Card variant="dark" className="pos-register stack-sm">
              <div className="section-header">
                <div>
                  <p className="stat-label">Current Bill</p>
                  <h2 className="pos-register-total">{formatPaise(totalPaise)}</h2>
                </div>
                {billItems.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--outline-dark btn--sm"
                    onClick={clearRegister}
                  >
                    Clear
                  </button>
                )}
              </div>

              <form className="stack-sm" onSubmit={handleGenerateBill}>
                {billItems.length === 0 ? (
                  <p className="pos-empty-note">
                    Tap products on the left to add items to this bill.
                  </p>
                ) : (
                  <div className="pos-line-list">
                    {billItems.map((item) => (
                      <div key={item.key} className="pos-line-row">
                        <div className="pos-line-info">
                          <span className="pos-line-name">
                            {item.name}
                            {item.isCustom && <em className="pos-custom-tag">custom</em>}
                          </span>
                          <span className="pos-line-unit">{formatPaise(item.pricePaise)} each</span>
                        </div>
                        <div className="pos-line-controls">
                          <button
                            type="button"
                            className="pos-qty-btn"
                            aria-label={`Decrease ${item.name}`}
                            onClick={() => updateBillItemQty(item.key, -1)}
                          >
                            −
                          </button>
                          <span className="pos-qty-val">{item.qty}</span>
                          <button
                            type="button"
                            className="pos-qty-btn"
                            aria-label={`Increase ${item.name}`}
                            onClick={() => updateBillItemQty(item.key, 1)}
                          >
                            +
                          </button>
                          <span className="pos-line-sum">
                            {formatPaise(item.pricePaise * item.qty)}
                          </span>
                          <button
                            type="button"
                            className="pos-remove-btn"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => removeBillItem(item.key)}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pos-form-2col">
                  <label className="field">
                    <span className="pos-field-label">Customer (optional)</span>
                    <input
                      type="text"
                      className="text-input pos-dark-input"
                      placeholder="Walk-in customer"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="pos-field-label">Phone (optional)</span>
                    <input
                      type="tel"
                      className="text-input pos-dark-input"
                      placeholder="+91..."
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                    />
                  </label>
                </div>

                <div className="pos-form-2col">
                  <label className="field">
                    <span className="pos-field-label">Discount (₹)</span>
                    <input
                      type="number"
                      className="text-input pos-dark-input"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={discountRupees}
                      onChange={(e) => setDiscountRupees(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="pos-field-label">GST / Tax</span>
                    <select
                      className="text-input pos-dark-input"
                      value={taxRatePercent}
                      onChange={(e) => setTaxRatePercent(Number(e.target.value))}
                    >
                      {TAX_RATES.map((rate) => (
                        <option key={rate} value={rate}>
                          {rate === 0 ? 'None (0%)' : `${rate}%`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <span className="pos-field-label">Payment Method</span>
                  <div className="pos-method-row">
                    {PAYMENT_METHODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`pos-method-pill ${paymentMethod === m.id ? 'pos-method-pill--active' : ''}`}
                        onClick={() => setPaymentMethod(m.id)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {paymentMethod === 'cash' && (
                  <label className="field">
                    <span className="pos-field-label">Cash received (optional ₹)</span>
                    <input
                      type="number"
                      className="text-input pos-dark-input"
                      min="0"
                      step="0.01"
                      placeholder="Calculate change due..."
                      value={cashTenderedRupees}
                      onChange={(e) => setCashTenderedRupees(e.target.value)}
                    />
                    {hasCashTendered && amountTenderedPaise >= totalPaise && (
                      <span className="pos-change-pill">
                        Change due: {formatPaise(changePaise)}
                      </span>
                    )}
                  </label>
                )}

                <label className="field">
                  <span className="pos-field-label">Note (optional)</span>
                  <input
                    type="text"
                    className="text-input pos-dark-input"
                    maxLength={240}
                    placeholder="UPI ref, warranty note..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>

                <div className="pos-totals-box">
                  <div className="pos-totals-row">
                    <span>Subtotal</span>
                    <span>{formatPaise(subtotalPaise)}</span>
                  </div>
                  {discountPaise > 0 && (
                    <div className="pos-totals-row">
                      <span>Discount</span>
                      <span>−{formatPaise(discountPaise)}</span>
                    </div>
                  )}
                  {taxRatePercent > 0 && (
                    <div className="pos-totals-row">
                      <span>Tax ({taxRatePercent}%)</span>
                      <span>{formatPaise(taxPaise)}</span>
                    </div>
                  )}
                  <div className="pos-totals-row pos-totals-row--grand">
                    <span>Total</span>
                    <span>{formatPaise(totalPaise)}</span>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="light"
                  disabled={submitting || billItems.length === 0 || totalPaise < 1}
                >
                  {submitting ? 'Generating bill...' : 'Generate Bill & Deduct Stock'}
                </Button>
              </form>
            </Card>
          </aside>
        </section>
      )}

      {activeTab === 'history' && (
        <Card className="stack-md vendor-card">
          <div className="section-header">
            <p className="section-label">
              Offline Bill History ({filteredBills.length} / {bills.length})
            </p>
            <Button
              variant="outline"
              className="btn--sm"
              disabled={filteredBills.length === 0}
              onClick={() => downloadBillsCsv(filteredBills, store.slug)}
            >
              Export CSV
            </Button>
          </div>

          <div className="pos-toolbar">
            <input
              type="search"
              className="text-input pos-search"
              placeholder="Search invoice #, customer, phone..."
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
            />
            <div className="filter-pills">
              {['all', 'paid', 'void'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`view-pill ${historyStatus === st ? 'view-pill--active' : ''}`}
                  onClick={() => setHistoryStatus(st)}
                >
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              ))}
            </div>
            <div className="filter-pills">
              {['all', 'cash', 'upi', 'card'].map((pm) => (
                <button
                  key={pm}
                  type="button"
                  className={`view-pill ${historyPayment === pm ? 'view-pill--active' : ''}`}
                  onClick={() => setHistoryPayment(pm)}
                >
                  {pm === 'all' ? 'All methods' : pm.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {filteredBills.length === 0 ? (
            <p className="muted-copy">No offline bills match your filters yet.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Total</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBills.map((bill) => (
                    <tr key={bill.id}>
                      <td className="mono-meta">{bill.invoiceNumber}</td>
                      <td className="mono-meta">
                        {new Date(bill.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td>
                        {bill.customerName || 'Walk-in'}
                        {bill.customerPhone && (
                          <div className="mono-meta">{bill.customerPhone}</div>
                        )}
                      </td>
                      <td>{bill.items.map((item) => `${item.name} ×${item.qty}`).join(', ')}</td>
                      <td>
                        <span className="status-badge">{bill.paymentMethod.toUpperCase()}</span>
                      </td>
                      <td>
                        <span
                          className={`status-badge ${bill.status === 'paid' ? 'status-badge--approved' : 'status-badge--suspended'}`}
                        >
                          {bill.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="mono-meta">
                        <strong>{formatPaise(bill.totalPaise)}</strong>
                      </td>
                      <td>
                        <div className="actions-inline">
                          <Button
                            variant="outline"
                            className="btn--sm"
                            onClick={() => setReceiptBill(bill)}
                          >
                            Receipt
                          </Button>
                          {bill.status === 'paid' && (
                            <Button
                              variant="outline"
                              className="btn--sm"
                              onClick={() => handleVoidBill(bill)}
                            >
                              Void
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {receiptBill && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt ${receiptBill.invoiceNumber}`}
          onClick={() => setReceiptBill(null)}
        >
          <div className="receipt-modal" onClick={(e) => e.stopPropagation()}>
            <div id="printable-receipt" className="receipt-paper">
              <div className="receipt-header">
                <h2>{store.name}</h2>
                <p className="mono-meta">@{store.slug} · Kiri Offline Bill</p>
                <p className="mono-meta">{receiptBill.invoiceNumber}</p>
                <p className="mono-meta">
                  {new Date(receiptBill.createdAt).toLocaleString('en-IN')}
                </p>
                {receiptBill.status === 'void' && (
                  <p className="receipt-void-stamp">VOIDED — STOCK RESTORED</p>
                )}
              </div>

              {(receiptBill.customerName || receiptBill.customerPhone) && (
                <div className="receipt-section mono-meta">
                  {receiptBill.customerName && <div>Customer: {receiptBill.customerName}</div>}
                  {receiptBill.customerPhone && <div>Phone: {receiptBill.customerPhone}</div>}
                </div>
              )}

              <table className="receipt-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {receiptBill.items.map((item, idx) => (
                    <tr key={`${item.name}-${idx}`}>
                      <td>
                        {item.name}
                        <div className="mono-meta">{formatPaise(item.pricePaise)} ea</div>
                      </td>
                      <td>{item.qty}</td>
                      <td className="num">{formatPaise(item.pricePaise * item.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="receipt-totals">
                <div className="receipt-total-row">
                  <span>Subtotal</span>
                  <span>{formatPaise(receiptBill.subtotalPaise)}</span>
                </div>
                {receiptBill.discountPaise > 0 && (
                  <div className="receipt-total-row">
                    <span>Discount</span>
                    <span>−{formatPaise(receiptBill.discountPaise)}</span>
                  </div>
                )}
                {receiptBill.taxRatePercent > 0 && (
                  <div className="receipt-total-row">
                    <span>Tax ({receiptBill.taxRatePercent}%)</span>
                    <span>{formatPaise(receiptBill.taxPaise)}</span>
                  </div>
                )}
                <div className="receipt-total-row receipt-total-row--grand">
                  <span>Total</span>
                  <span>{formatPaise(receiptBill.totalPaise)}</span>
                </div>
                <div className="receipt-total-row mono-meta">
                  <span>Paid via</span>
                  <span>{receiptBill.paymentMethod.toUpperCase()}</span>
                </div>
                {receiptBill.amountTenderedPaise != null && (
                  <>
                    <div className="receipt-total-row mono-meta">
                      <span>Cash received</span>
                      <span>{formatPaise(receiptBill.amountTenderedPaise)}</span>
                    </div>
                    <div className="receipt-total-row mono-meta">
                      <span>Change due</span>
                      <span>{formatPaise(receiptBill.changePaise)}</span>
                    </div>
                  </>
                )}
              </div>

              {receiptBill.notes && <p className="receipt-note mono-meta">{receiptBill.notes}</p>}

              <p className="receipt-footer mono-meta">Thank you for shopping at {store.name}!</p>
            </div>

            <div className="receipt-actions no-print">
              <Button onClick={() => window.print()}>Print Receipt</Button>
              {receiptBill.status === 'paid' && (
                <Button variant="outline" onClick={() => handleVoidBill(receiptBill)}>
                  Void &amp; Restock
                </Button>
              )}
              <Button variant="outline" onClick={() => setReceiptBill(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
