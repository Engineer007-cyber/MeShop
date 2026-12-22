import { useState } from 'react';
import { Field } from './ui';
import { LoadingButton } from './motion';

export const EMPTY_ADDRESS = { fullName: '', phone: '', street: '', city: '', state: '', postalCode: '', country: 'France' };

/** Address fields with browser autofill hints (SRS §3.2 mobile checkout). */
export default function AddressForm({ initial = EMPTY_ADDRESS, onSubmit, submitLabel = 'Enregistrer', loading, children, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY_ADDRESS, ...initial });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      <Field label="Nom complet">
        <input className="input" required autoComplete="name" value={form.fullName} onChange={set('fullName')} />
      </Field>
      <Field label="Téléphone">
        <input className="input" type="tel" autoComplete="tel" inputMode="tel" value={form.phone} onChange={set('phone')} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Adresse">
          <input className="input" required minLength={3} autoComplete="street-address" value={form.street} onChange={set('street')} placeholder="N° et nom de rue" />
        </Field>
      </div>
      <Field label="Code postal">
        <input className="input" required autoComplete="postal-code" inputMode="numeric" value={form.postalCode} onChange={set('postalCode')} />
      </Field>
      <Field label="Ville">
        <input className="input" required autoComplete="address-level2" value={form.city} onChange={set('city')} />
      </Field>
      <Field label="Région / État (optionnel)">
        <input className="input" autoComplete="address-level1" value={form.state} onChange={set('state')} />
      </Field>
      <Field label="Pays">
        <input className="input" required autoComplete="country-name" value={form.country} onChange={set('country')} />
      </Field>
      {children && <div className="sm:col-span-2">{children}</div>}
      <div className="flex gap-3 sm:col-span-2">
        {onCancel && (
          <button type="button" className="btn-outline flex-1 sm:flex-none" onClick={onCancel}>
            Annuler
          </button>
        )}
        <LoadingButton className="btn-primary btn-lg flex-1 sm:flex-none" loading={loading} loadingText="Enregistrement…">
          {submitLabel}
        </LoadingButton>
      </div>
    </form>
  );
}
