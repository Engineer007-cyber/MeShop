import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage, useCreateOrderMutation, useQuoteQuery, useVerifyRazorpayMutation } from '../app/api';
import AddressForm from '../components/AddressForm';
import { EmptyState, Img, PageLoader, Spinner } from '../components/ui';
import { IndeterminateBar, LoadingButton, ProgressBar } from '../components/motion';

const STEP_LABELS = ['Adresse', 'Livraison', 'Paiement', 'Vérification'];

/** Overall checkout progress shown above the accordion. */
function CheckoutProgress({ step }) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted">
        <span>
          Étape {step} sur {STEP_LABELS.length} — <span className="text-obsidian">{STEP_LABELS[step - 1]}</span>
        </span>
        <span className="tabular-nums">{Math.round((step / STEP_LABELS.length) * 100)} %</span>
      </div>
      <ProgressBar value={(step / STEP_LABELS.length) * 100} />
      <ol className="mt-3 hidden grid-cols-4 text-center text-xs sm:grid">
        {STEP_LABELS.map((label, i) => (
          <li key={label} className={`transition-colors ${i < step ? 'font-semibold text-primary' : 'text-muted'}`}>
            <i className={`fa-solid ${i < step - 1 ? 'fa-circle-check' : i === step - 1 ? 'fa-circle-dot' : 'fa-circle'} mr-1`} />
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Full-screen state while the order is created and the payment page is being opened. */
function PaymentOverlay() {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/90 p-6 backdrop-blur-sm animate-fade-in" role="alert" aria-busy="true">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-2xl text-white animate-pop">
          <i className="fa-solid fa-lock" />
        </span>
        <h2 className="mt-5 text-xl font-bold">Préparation du paiement sécurisé</h2>
        <p className="mt-1 text-sm text-muted">Réservation de vos articles et connexion à la plateforme de paiement…</p>
        <IndeterminateBar className="mt-6" label="Redirection vers le paiement" />
      </div>
    </div>
  );
}
import { useAuth, useDocumentTitle, useStore, useToast } from '../hooks';
import { SummaryRows } from './Cart';

const GATEWAYS = {
  Stripe: { label: 'Carte bancaire', detail: 'Visa, Mastercard, Apple Pay, Google Pay — via Stripe', icons: ['fa-cc-visa', 'fa-cc-mastercard', 'fa-cc-apple-pay'] },
  Razorpay: { label: 'UPI, cartes & wallets', detail: 'UPI, cartes, Netbanking, wallets — via Razorpay', icons: ['fa-cc-visa', 'fa-google-pay'] },
  Mock: { label: 'Paiement de test', detail: 'Passerelle simulée (développement uniquement)', icons: [] },
};

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

function Step({ n, title, open, done, summary, onEdit, children }) {
  return (
    <section className={`card overflow-hidden ${open ? 'ring-2 ring-primary-100' : ''}`}>
      <header className="flex items-center gap-3 p-4 sm:p-5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-300 ${done && !open ? 'bg-emerald-500 text-white' : open ? 'bg-primary text-white' : 'bg-cloud text-muted'}`}>
          {done && !open ? <i className="fa-solid fa-check animate-pop" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{title}</h2>
          {!open && summary && <p className="truncate text-sm text-muted">{summary}</p>}
        </div>
        {!open && done && (
          <button className="link text-sm" onClick={onEdit}>
            Modifier
          </button>
        )}
      </header>
      {open && <div className="border-t border-cloud p-4 animate-slide-up sm:p-5">{children}</div>}
    </section>
  );
}

/** FR-3.3: single-column accordion checkout (address → shipping → payment → review). */
export default function Checkout() {
  useDocumentTitle('Paiement');
  const { user } = useAuth();
  const { config, money } = useStore();
  const notify = useToast();
  const navigate = useNavigate();

  const defaultAddress = user.addresses?.find((a) => a.isDefault) || user.addresses?.[0];
  const [step, setStep] = useState(1);
  const [addressId, setAddressId] = useState(defaultAddress?._id || null);
  const [newAddress, setNewAddress] = useState(null);
  const [showForm, setShowForm] = useState(!defaultAddress);
  const [saveAddress, setSaveAddress] = useState(true);
  const [shippingMethod, setShippingMethod] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState(null);
  const [paying, setPaying] = useState(false);

  const { data: quote, isLoading, isFetching } = useQuoteQuery({ couponCode, shippingMethod });
  const pendingGuestItems = useSelector((s) => s.guestCart.items.length);
  const [createOrder] = useCreateOrderMutation();
  const [verifyRazorpay] = useVerifyRazorpayMutation();

  const gateways = Object.entries(config?.gateways || {}).filter(([, on]) => on).map(([id]) => id);
  useEffect(() => {
    if (!paymentMethod && gateways.length) setPaymentMethod(gateways[0]);
  }, [gateways.join(), paymentMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (couponCode && quote?.couponError) notify.error(quote.couponError);
  }, [quote?.couponError, couponCode, notify]);

  // Right after login the guest cart is still being merged into the account cart (see SessionSync).
  if (isLoading || pendingGuestItems > 0) return <PageLoader label={pendingGuestItems ? 'Synchronisation de votre panier…' : 'Chargement…'} />;
  if (!quote?.lines.length) {
    return (
      <div className="container-page py-16">
        <EmptyState icon="fa-bag-shopping" title="Votre panier est vide" action={<Link to="/shop" className="btn-primary">Retour à la boutique</Link>} />
      </div>
    );
  }

  const selectedAddress = newAddress || user.addresses?.find((a) => a._id === addressId);
  const addressSummary = selectedAddress && `${selectedAddress.fullName || user.name}, ${selectedAddress.street}, ${selectedAddress.postalCode} ${selectedAddress.city}`;
  const method = config?.shippingMethods?.find((m) => m.id === shippingMethod);

  const placeOrder = async () => {
    setPaying(true);
    try {
      const body = {
        shippingMethod,
        paymentMethod,
        couponCode: quote.couponCode || undefined,
        ...(newAddress ? { shippingAddress: newAddress, saveAddress } : { addressId }),
      };
      const { order, payment } = await createOrder(body).unwrap();

      if (payment.type === 'redirect') {
        // Stripe Checkout (hosted) or the dev test gateway.
        if (payment.url.startsWith(window.location.origin)) navigate(new URL(payment.url).pathname);
        else window.location.assign(payment.url);
        return;
      }
      if (payment.type === 'razorpay') {
        if (!(await loadRazorpay())) throw new Error('Impossible de charger Razorpay');
        const rzp = new window.Razorpay({
          key: payment.keyId,
          order_id: payment.razorpayOrderId,
          amount: payment.amount,
          currency: payment.currency,
          name: payment.name,
          description: `Commande ${order.orderNumber}`,
          prefill: payment.prefill,
          theme: { color: '#6B46C1' },
          handler: async (res) => {
            try {
              await verifyRazorpay({
                orderId: order._id,
                razorpayOrderId: res.razorpay_order_id,
                razorpayPaymentId: res.razorpay_payment_id,
                razorpaySignature: res.razorpay_signature,
              }).unwrap();
              navigate(`/checkout/success?order=${order._id}`);
            } catch (err) {
              notify.error(errorMessage(err));
            }
          },
          modal: { ondismiss: () => navigate(`/checkout/cancel?order=${order._id}`) },
        });
        setPaying(false); // Razorpay shows its own modal
        rzp.open();
      }
    } catch (err) {
      notify.error(err?.message && !err.data ? err.message : errorMessage(err));
      setPaying(false);
    }
  };

  return (
    <div className="container-page py-6 pb-32 lg:py-10">
      {paying && <PaymentOverlay />}
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-3xl font-bold">Paiement</h1>
        <span className="text-sm text-muted">
          <i className="fa-solid fa-lock text-emerald-600" /> Paiement sécurisé
        </span>
      </div>
      <CheckoutProgress step={step} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px] lg:gap-8">
        <div className="space-y-4">
          <Step n={1} title="Adresse de livraison" open={step === 1} done={Boolean(selectedAddress)} summary={addressSummary} onEdit={() => setStep(1)}>
            {user.addresses?.length > 0 && !showForm && (
              <div className="space-y-3">
                {user.addresses.map((a) => (
                  <label key={a._id} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 ${addressId === a._id && !newAddress ? 'border-primary bg-primary-50' : 'border-cloud'}`}>
                    <input
                      type="radio"
                      name="address"
                      className="mt-1 h-5 w-5 accent-primary"
                      checked={addressId === a._id && !newAddress}
                      onChange={() => {
                        setAddressId(a._id);
                        setNewAddress(null);
                      }}
                    />
                    <span className="text-sm">
                      <b>{a.fullName || user.name}</b> {a.isDefault && <span className="badge ml-1 bg-primary-100 text-primary">Par défaut</span>}
                      <br />
                      {a.street}, {a.postalCode} {a.city}, {a.country}
                      {a.phone && <><br />{a.phone}</>}
                    </span>
                  </label>
                ))}
                {newAddress && (
                  <div className="rounded-xl border-2 border-primary bg-primary-50 p-4 text-sm">
                    <b>{newAddress.fullName}</b>
                    <br />
                    {newAddress.street}, {newAddress.postalCode} {newAddress.city}, {newAddress.country}
                  </div>
                )}
                <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                  <button className="btn-outline" onClick={() => setShowForm(true)}>
                    <i className="fa-solid fa-plus" /> Nouvelle adresse
                  </button>
                  <button className="btn-primary btn-lg sm:ml-auto" disabled={!selectedAddress} onClick={() => setStep(2)}>
                    Continuer
                  </button>
                </div>
              </div>
            )}
            {showForm && (
              <AddressForm
                initial={newAddress || { fullName: user.name, phone: user.phone || '' }}
                submitLabel="Utiliser cette adresse"
                onCancel={user.addresses?.length ? () => setShowForm(false) : undefined}
                onSubmit={(addr) => {
                  setNewAddress(addr);
                  setShowForm(false);
                  setStep(2);
                }}
              >
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" className="h-5 w-5 accent-primary" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                  Enregistrer cette adresse dans mon compte
                </label>
              </AddressForm>
            )}
          </Step>

          <Step n={2} title="Mode de livraison" open={step === 2} done={step > 2} summary={method && `${method.label} — ${quote.shippingPrice === 0 ? 'Offerte' : money(quote.shippingPrice)}`} onEdit={() => setStep(2)}>
            <div className="space-y-3">
              {config?.shippingMethods?.map((m) => {
                const free = m.id === 'standard' && quote.itemsPrice - quote.discountPrice >= quote.freeShippingThreshold;
                return (
                  <label key={m.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-4 ${shippingMethod === m.id ? 'border-primary bg-primary-50' : 'border-cloud'}`}>
                    <input type="radio" name="shipping" className="h-5 w-5 accent-primary" checked={shippingMethod === m.id} onChange={() => setShippingMethod(m.id)} />
                    <i className={`fa-solid ${m.id === 'express' ? 'fa-truck-fast' : 'fa-truck'} text-primary`} />
                    <span className="flex-1 text-sm font-medium">{m.label}</span>
                    <span className="text-sm font-bold">{free ? <span className="text-emerald-700">Offerte</span> : money(m.price)}</span>
                  </label>
                );
              })}
              <button className="btn-primary btn-lg w-full sm:w-auto" onClick={() => setStep(3)}>
                Continuer
              </button>
            </div>
          </Step>

          <Step n={3} title="Paiement" open={step === 3} done={step > 3} summary={paymentMethod && GATEWAYS[paymentMethod]?.label} onEdit={() => setStep(3)}>
            {gateways.length === 0 ? (
              <p className="text-sm text-red-600">Aucun moyen de paiement n’est configuré sur le serveur.</p>
            ) : (
              <div className="space-y-3">
                {gateways.map((g) => (
                  <label key={g} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-4 ${paymentMethod === g ? 'border-primary bg-primary-50' : 'border-cloud'}`}>
                    <input type="radio" name="payment" className="h-5 w-5 accent-primary" checked={paymentMethod === g} onChange={() => setPaymentMethod(g)} />
                    <span className="flex-1">
                      <span className="block text-sm font-semibold">{GATEWAYS[g].label}</span>
                      <span className="block text-xs text-muted">{GATEWAYS[g].detail}</span>
                    </span>
                    <span className="hidden gap-1 text-2xl text-muted sm:flex">
                      {GATEWAYS[g].icons.map((i) => <i key={i} className={`fa-brands ${i}`} />)}
                      {g === 'Mock' && <i className="fa-solid fa-flask text-xl" />}
                    </span>
                  </label>
                ))}
                <p className="flex items-start gap-2 text-xs text-muted">
                  <i className="fa-solid fa-shield-halved mt-0.5 text-emerald-600" />
                  Vos données bancaires ne transitent jamais par nos serveurs : elles sont saisies directement chez notre prestataire de paiement certifié PCI-DSS.
                </p>
                <button className="btn-primary btn-lg w-full sm:w-auto" disabled={!paymentMethod} onClick={() => setStep(4)}>
                  Continuer
                </button>
              </div>
            )}
          </Step>

          <Step n={4} title="Vérification & commande" open={step === 4} done={false}>
            <ul className="divide-y divide-cloud">
              {quote.lines.map((l) => (
                <li key={l.productId + (l.variantSku || '')} className="flex items-center gap-3 py-3">
                  <Img src={l.image} alt="" className="h-16 w-14 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate font-medium">{l.title}</p>
                    <p className="text-muted">
                      {l.variantName && `${l.variantName} · `}Qté {l.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">{money(l.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <button className="btn-primary btn-lg mt-4 hidden w-full lg:flex" onClick={placeOrder} disabled={paying || isFetching || quote.issues.length > 0}>
              {paying ? <Spinner className="text-white" /> : <i className="fa-solid fa-lock" />} Payer {money(quote.totalPrice)}
            </button>
          </Step>
        </div>

        <aside className="card h-fit p-5 lg:sticky lg:top-24">
          <h2 className="mb-4 text-lg font-bold">Votre commande</h2>
          {quote.issues.length > 0 && (
            <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {quote.issues.map((i) => <p key={i.message}>{i.message}</p>)}
              <Link to="/cart" className="link mt-1 inline-block">Modifier le panier</Link>
            </div>
          )}
          <form
            className="mb-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setCouponCode(couponInput.trim() || null);
            }}
          >
            <input className="input h-11 min-w-0 py-0 uppercase" placeholder="Code promo" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} aria-label="Code promo" />
            <LoadingButton className="btn-dark h-11 shrink-0" loading={isFetching && Boolean(couponCode) && couponCode === couponInput.trim()}>
              Appliquer
            </LoadingButton>
          </form>
          {quote.couponCode && (
            <p className="-mt-3 mb-4 flex items-center justify-between text-sm text-emerald-700">
              <span><i className="fa-solid fa-tag" /> {quote.couponCode} appliqué</span>
              <button className="text-xs text-muted underline" onClick={() => { setCouponCode(null); setCouponInput(''); }}>Retirer</button>
            </p>
          )}
          {isFetching && <IndeterminateBar className="mb-3 !h-1" label="Recalcul des totaux" />}
          <div className={`transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <SummaryRows cart={quote} money={money} />
          </div>
        </aside>
      </div>

      {step === 4 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cloud bg-white p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] lg:hidden">
          <button className="btn-primary btn-lg w-full" onClick={placeOrder} disabled={paying || isFetching || quote.issues.length > 0}>
            {paying ? <Spinner className="text-white" /> : <i className="fa-solid fa-lock" />} Payer {money(quote.totalPrice)}
          </button>
        </div>
      )}
    </div>
  );
}
