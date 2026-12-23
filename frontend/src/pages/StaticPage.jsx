import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/ui';
import { useDocumentTitle } from '../hooks';

const PAGES = {
  livraison: {
    title: 'Livraison & retours',
    body: [
      ['Délais', 'Livraison standard en 3 à 5 jours ouvrés, express en 24 à 48 h. Un numéro de suivi vous est envoyé par email dès l’expédition.'],
      ['Frais', 'La livraison standard est offerte dès 30 000 FCFA d’achat (après remise). Sinon 3 000 FCFA ; express 8 500 FCFA.'],
      ['Retours', 'Vous disposez de 30 jours après réception pour nous retourner un article non porté, dans son emballage d’origine. Le remboursement intervient sous 7 jours après réception du colis.'],
    ],
  },
  contact: {
    title: 'Nous contacter',
    body: [
      ['Service client 24/7', 'Écrivez-nous à support@meshop.com, nous répondons en moins de 24 h.'],
      ['Suivi de commande', 'Retrouvez l’état de vos commandes en temps réel depuis votre espace « Mes commandes ».'],
    ],
  },
  faq: {
    title: 'Questions fréquentes',
    body: [
      ['Le paiement est-il sécurisé ?', 'Oui. Les paiements sont traités par Stripe et Razorpay ; vos données bancaires ne transitent jamais par nos serveurs.'],
      ['Puis-je annuler ma commande ?', 'Oui, tant qu’elle n’a pas été expédiée, depuis la page de détail de votre commande.'],
      ['Mon panier est-il sauvegardé ?', 'Votre panier est conservé sur votre appareil, puis fusionné avec votre compte dès que vous vous connectez.'],
    ],
  },
  cgv: {
    title: 'Conditions générales de vente',
    body: [['Objet', 'Les présentes conditions régissent les ventes réalisées sur la boutique MeShop. Les prix sont indiqués TTC. (Texte à compléter par le service juridique.)']],
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    body: [['Données collectées', 'Nous collectons uniquement les données nécessaires au traitement de vos commandes (identité, adresse, email). Elles ne sont jamais revendues. (Texte à compléter.)']],
  },
  'mentions-legales': {
    title: 'Mentions légales',
    body: [['Éditeur', 'MeShop — boutique en ligne. (Raison sociale, siège et hébergeur à compléter.)']],
  },
};

export function NotFound() {
  useDocumentTitle('Page introuvable');
  return (
    <div className="container-page py-16">
      <EmptyState icon="fa-compass" title="Page introuvable" action={<Link to="/" className="btn-primary">Retour à l’accueil</Link>}>
        La page que vous cherchez n’existe pas ou a été déplacée.
      </EmptyState>
    </div>
  );
}

export default function StaticPage() {
  const { slug } = useParams();
  const page = PAGES[slug];
  useDocumentTitle(page?.title || 'Page introuvable');
  if (!page) return <NotFound />;
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="mb-8 text-3xl font-bold">{page.title}</h1>
      <div className="space-y-6">
        {page.body.map(([h, p]) => (
          <section key={h}>
            <h2 className="mb-1 text-lg font-semibold text-primary">{h}</h2>
            <p className="leading-relaxed text-obsidian/80">{p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
