import { useState } from 'react';
import { Store } from '../api/index.js';
import { errorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useUI } from '../context/UIContext.jsx';
import { codeAlreadySent, formatWait, throttleMessage } from '../lib/passwordReset.js';
import Icon from './Icon.jsx';
import { Button, cx } from './ui.jsx';

// "Agora não" esconde a faixa só nesta aba/sessão do navegador; ela volta no próximo acesso
const hiddenKey = (storeId) => `delicardapio:admin:email-verify-hidden:${storeId}`;
const isHidden = (storeId) => { try { return sessionStorage.getItem(hiddenKey(storeId)) === '1'; } catch { return false; } };

/**
 * Faixa "Confirme seu e-mail" (18/12/2026). Não bloqueia nada: aparece enquanto a loja não confirmou o e-mail
 * (store.emailVerifiedAt null). O código de 6 dígitos sai no cadastro e pode ser reenviado daqui.
 */
export default function EmailVerifyBanner() {
  const { store, setStore } = useAuth();
  const ui = useUI();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(''); // recado neutro (ex.: código recém-enviado)
  const [busy, setBusy] = useState(null); // 'verify' | 'resend' | null
  const [hidden, setHidden] = useState(() => (store ? isHidden(store.id) : false));

  if (!store || store.emailVerifiedAt || hidden) return null;

  const verify = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError('Digite o código de 6 dígitos que enviamos por e-mail.'); return; }
    setBusy('verify'); setError(''); setInfo('');
    try {
      const r = await Store.verifyEmail(code);
      setStore((prev) => ({ ...prev, emailVerifiedAt: r.emailVerifiedAt ?? new Date().toISOString() }));
      ui.success('E-mail confirmado. Obrigado!');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    setBusy('resend'); setError(''); setInfo('');
    try {
      const r = await Store.resendEmailVerification();
      if (r.verified) { setStore((prev) => ({ ...prev, emailVerifiedAt: prev.emailVerifiedAt ?? new Date().toISOString() })); return; }
      setOpen(true);
      ui.success(`Enviamos um novo código para ${store.email}.`);
    } catch (err) {
      if (codeAlreadySent(err)) setInfo(`Um código acabou de ser enviado. Confira sua caixa de entrada (e o spam) ou peça outro em ${formatWait(err.retryAfterSeconds ?? 60)}.`);
      else setError(err?.status === 429 ? throttleMessage(err) : errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const later = () => {
    try { sessionStorage.setItem(hiddenKey(store.id), '1'); } catch { /* sem storage: some só até recarregar */ }
    setHidden(true);
  };

  return (
    <div role="status" data-testid="email-verify-banner" className="border-b border-orange/30 bg-orange-light px-4 py-2.5 text-sm text-ink">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center">
        <Icon name="mail" className="hidden size-5 shrink-0 text-orange-deep sm:block" />
        <span>
          <b>Confirme seu e-mail.</b> Enviamos um código de 6 dígitos para <b className="break-all">{store.email}</b>.
        </span>
        {!open && (
          <span className="flex items-center gap-3">
            <button type="button" onClick={() => setOpen(true)} className="font-bold text-orange-deep underline underline-offset-2">Digitar código</button>
            <button type="button" onClick={later} className="text-ink-soft underline underline-offset-2">Agora não</button>
          </span>
        )}
      </div>

      {open && (
        <form onSubmit={verify} className="mx-auto mt-2 flex max-w-xl flex-wrap items-center justify-center gap-2" noValidate>
          <label htmlFor="email-verify-code" className="sr-only">Código de 6 dígitos</label>
          <input
            id="email-verify-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); setInfo(''); }}
            aria-invalid={!!error}
            aria-describedby={error ? 'email-verify-error' : undefined}
            className={cx(
              'w-36 rounded-xl border bg-white px-3 py-2 text-center font-mono text-lg tracking-[.3em] text-ink focus:outline-none focus:ring-2',
              error ? 'border-cherry focus:ring-cherry/20' : 'border-line focus:border-orange focus:ring-orange/20',
            )}
            autoFocus
          />
          <Button type="submit" size="sm" loading={busy === 'verify'} disabled={!!busy && busy !== 'verify'}>Confirmar</Button>
          <Button kind="ghost" size="sm" onClick={resend} loading={busy === 'resend'} disabled={!!busy && busy !== 'resend'}>Reenviar código</Button>
          <Button kind="ghost" size="sm" onClick={() => { setOpen(false); setError(''); }} disabled={!!busy}>Fechar</Button>
        </form>
      )}
      {error && <p id="email-verify-error" className="mx-auto mt-1.5 max-w-xl text-center text-xs font-semibold text-cherry">{error}</p>}
      {!error && info && <p className="mx-auto mt-1.5 max-w-xl text-center text-xs font-medium text-ink-soft">{info}</p>}
    </div>
  );
}
