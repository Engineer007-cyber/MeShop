import { useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { api, errorMessage, useCancelOrderMutation, useConfirmMockPaymentMutation, useOrderQuery, useRetryPaymentMutation } from '../app/api';
import { PageLoader } from '../components/ui';
import { IndeterminateBar, LoadingButton } from '../components/motion';
import { useDocumentTitle, useStore, useToast } from '../hooks';

export function CheckoutSuccess() {
  useDocumentTitle('Commande confirmée');
  const [params] = useSearchParams();
  const id = params.get('order');
  const dispatch = useDispatch();
  const [polling, setPolling] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setPolling(false), 30000);
    return () => clearTimeout(t);
  }, []);
  // Payment confirmation arrives asynchronously via webhook: poll (max 30 s) until the order is paid.
  const { data, isLoading } = useOrderQuery(id, { skip: !id, pollingInterval: polling ? 2000 : 0 });
  const order = data?.order;
  const { money } = useStore();

  useEffect(() => {
    if (order?.isPaid) {
      setPolling(false);
      dispatch(api.util.invalidateTags(['Cart', 'Product']));
    }
  }, [order?.isPaid, dispatch]);

  if (isLoading || !order) return <PageLoader />;

  return (
    <div className="container-page flex max-w-2xl flex-col items-center py-16 text-center">
      {order.isPaid ? (
        <>
          {/* Success badge: pops in, with an expanding halo behind it. */}
          <span className="relative flex h-20 w-20 items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-emerald-200 animate-ping [animation-iteration-count:2]" />
            <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-4xl text-white shadow-lg shadow-emerald-500/30 animate-pop">
              <i className="fa-solid fa-check" />
            </span>
          </span>
          <h1 className="mt-6 text-3xl font-bold animate-slide-up">Merci pour votre commande !</h1>
          <p className="mt-2 text-muted animate-slide-up [animation-delay:120ms] [animation-fill-mode:both]">
            Commande <b className="text-obsidian">{order.orderNumber}</b> confirmée — {money(order.totalPrice)}. Un email de confirmation avec votre facture vous a été envoyé.
          </p>
          <ol className="mt-8 grid w-full grid-cols-3 gap-2 text-xs animate-slide-up [animation-delay:240ms] [animation-fill-mode:both]">
            {[
              ['fa-circle-check', 'Paiement reçu', true],
              ['fa-box-open', 'Préparation', false],
              ['fa-truck-fast', 'Expédition', false],
            ].map(([icon, label, done]) => (
              <li key={label} className={`rounded-xl p-3 ${done ? 'bg-emerald-50 text-emerald-800' : 'bg-cloud text-muted'}`}>
                <i className={`fa-solid ${icon} mb-1 block text-lg`} />
                {label}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-50 text-3xl text-primary">
            <i className="fa-solid fa-credit-card animate-pulse" />
          </span>
          <h1 className="mt-6 text-2xl font-bold">Confirmation du paiement en cours…</h1>
          <p className="mt-2 text-muted">Cela ne prend généralement que quelques secondes. Vous pouvez suivre votre commande depuis votre compte.</p>
          {polling ? (
            <IndeterminateBar className="mt-6 w-full max-w-xs" label="En attente de la confirmation du paiement" />
          ) : (
            <p className="mt-6 text-sm text-amber-700">
              <i className="fa-solid fa-clock mr-1" /> La confirmation prend plus de temps que prévu ; elle apparaîtra dans votre compte dès réception.
            </p>
          )}
        </>
      )}
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link to={`/orders/${order._id}`} className="btn-primary btn-lg">
          Suivre ma commande
        </Link>
        <Link to="/shop" className="btn-outline btn-lg">
          Continuer mes achats
        </Link>
      </div>
    </div>
  );
}

export function CheckoutCancel() {
  useDocumentTitle('Paiement annulé');
  const [params] = useSearchParams();
  const id = params.get('order');
  const { data } = useOrderQuery(id, { skip: !id });
  const [retry, { isLoading }] = useRetryPaymentMutation();
  const [cancel, { isLoading: cancelling }] = useCancelOrderMutation();
  const notify = useToast();
  const navigate = useNavigate();
  const order = data?.order;

  const pay = async () => {
    try {
      const { payment } = await retry(id).unwrap();
      if (payment.type === 'redirect') {
        if (payment.url.startsWith(window.location.origin)) navigate(new URL(payment.url).pathname);
        else window.location.assign(payment.url);
      } else navigate(`/orders/${id}`);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <div className="container-page flex max-w-2xl flex-col items-center py-16 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-4xl text-amber-600">
        <i className="fa-solid fa-credit-card" />
      </span>
      <h1 className="mt-6 text-3xl font-bold">Paiement non finalisé</h1>
      <p className="mt-2 text-muted">Votre commande {order?.orderNumber} est en attente de paiement. Les articles restent réservés pendant un court moment.</p>
      {order?.orderStatus === 'Pending' && !order.isPaid && (
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <LoadingButton className="btn-primary btn-lg" onClick={pay} loading={isLoading} loadingText="Redirection…" icon="fa-rotate-right">
            Réessayer le paiement
          </LoadingButton>
          <LoadingButton
            className="btn-outline btn-lg"
            loading={cancelling}
            loadingText="Annulation…"
            onClick={async () => {
              await cancel(id);
              navigate('/cart');
            }}
          >
            Annuler la commande
          </LoadingButton>
        </div>
      )}
    </div>
  );
}

/** Development-only simulated payment page (MOCK_PAYMENTS). */
export function MockPayment() {
  useDocumentTitle('Paiement de test');
  const { id } = useParams();
  const { data } = useOrderQuery(id);
  const [confirm, { isLoading }] = useConfirmMockPaymentMutation();
  const navigate = useNavigate();
  const notify = useToast();
  const { money } = useStore();
  const order = data?.order;
  if (!order) return <PageLoader />;

  return (
    <div className="container-page flex max-w-md py-16">
      <div className="card w-full p-6 text-center">
        <span className="badge bg-amber-100 text-amber-800">
          <i className="fa-solid fa-flask" /> Environnement de test
        </span>
        <h1 className="mt-4 text-2xl font-bold">Passerelle de paiement simulée</h1>
        <p className="mt-2 text-sm text-muted">Commande {order.orderNumber}</p>
        <p className="my-6 text-4xl font-extrabold text-primary">{money(order.totalPrice)}</p>
        <div className="flex flex-col gap-3">
          <LoadingButton
            className="btn-primary btn-lg"
            disabled={order.isPaid}
            loading={isLoading}
            loadingText="Traitement du paiement…"
            icon="fa-check"
            onClick={async () => {
              try {
                await confirm(id).unwrap();
                navigate(`/checkout/success?order=${id}`);
              } catch (err) {
                notify.error(errorMessage(err));
              }
            }}
          >
            Simuler un paiement réussi
          </LoadingButton>
          {isLoading && <IndeterminateBar label="Traitement du paiement" />}
          <button className="btn-outline btn-lg" onClick={() => navigate(`/checkout/cancel?order=${id}`)}>
            Simuler un abandon
          </button>
        </div>
      </div>
    </div>
  );
}

export function CheckoutRouter() {
  return (
    <Routes>
      <Route path="success" element={<CheckoutSuccess />} />
      <Route path="cancel" element={<CheckoutCancel />} />
      <Route path="mock/:id" element={<MockPayment />} />
    </Routes>
  );
}
