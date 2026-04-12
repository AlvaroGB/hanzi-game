import React from 'react';

function getCopy(uiLanguage) {
  if (uiLanguage === 'spanish') {
    return {
      title: 'Planes',
      subtitle: 'Desbloquea estudio ilimitado, trial completa y herramientas para profesores.',
      current: 'Estado actual',
      signIn: 'Inicia sesión para comprar un plan.',
      monthly: 'Mensual',
      yearly: 'Anual',
      pro: 'Pro',
      teacher: 'Teacher',
      business: 'Business',
      proDescription: 'Sesiones ilimitadas, radar y free practice desbloqueados.',
      teacherDescription: 'Todo Pro + clases, panel docente y hasta 30 alumnos activos.',
      businessDescription: 'Para academias y empresas. Venta asistida.',
      choose: 'Elegir plan',
      manage: 'Gestionar suscripción',
      contact: 'Contactar ventas',
      close: 'Cerrar',
      yearlySave: 'Mejor valor',
    };
  }

  return {
    title: 'Plans',
    subtitle: 'Unlock unlimited study, full trial conversion, and teacher tools.',
    current: 'Current access',
    signIn: 'Sign in to buy a plan.',
    monthly: 'Monthly',
    yearly: 'Yearly',
    pro: 'Pro',
    teacher: 'Teacher',
    business: 'Business',
    proDescription: 'Unlimited sessions, radar, and free practice unlocked.',
    teacherDescription: 'Everything in Pro plus classes, teacher dashboard, and up to 30 active students.',
    businessDescription: 'For schools and companies. Sales-assisted for now.',
    choose: 'Choose plan',
    manage: 'Manage subscription',
    contact: 'Contact sales',
    close: 'Close',
    yearlySave: 'Best value',
  };
}

function PlanCard({ title, description, accent, badges = [], onPrimary, primaryLabel }) {
  return (
    <div
      style={{
        background: 'linear-gradient(160deg, rgba(26,18,12,0.98) 0%, rgba(16,10,6,0.98) 100%)',
        border: `1px solid ${accent}`,
        borderRadius: 16,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h4 style={{ margin: 0, color: '#f4ddb3', fontSize: 16, fontWeight: 700 }}>{title}</h4>
        {badges.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {badges.map((badge) => (
              <span
                key={badge}
                style={{
                  fontSize: 10,
                  color: '#f4ddb3',
                  borderRadius: 999,
                  border: '1px solid rgba(255,255,255,0.15)',
                  padding: '3px 8px',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                }}
              >
                {badge}
              </span>
            ))}
          </div>
        )}
      </div>
      <p style={{ margin: 0, color: '#d0b993', fontSize: 13, lineHeight: 1.5 }}>{description}</p>
      {onPrimary && (
        <button
          onClick={onPrimary}
          style={{
            marginTop: 4,
            borderRadius: 12,
            border: `1px solid ${accent}`,
            background: `linear-gradient(135deg, ${accent}22 0%, ${accent}10 100%)`,
            color: '#f9e6bf',
            fontSize: 13,
            fontWeight: 700,
            padding: '10px 12px',
            cursor: 'pointer',
          }}
        >
          {primaryLabel}
        </button>
      )}
    </div>
  );
}

export default function PricingModal({
  isOpen,
  onClose,
  onCheckout,
  onManageSubscription,
  accessLabel,
  user,
  busy = false,
  error = null,
  uiLanguage = 'en',
}) {
  if (!isOpen) return null;
  const copy = getCopy(uiLanguage);

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center px-4"
      style={{ background: 'rgba(14,9,5,0.82)', backdropFilter: 'blur(5px)' }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(820px, 100%)',
          maxHeight: '88dvh',
          overflowY: 'auto',
          background: 'linear-gradient(180deg, #26180f 0%, #130d08 100%)',
          border: '1px solid rgba(212,168,82,0.3)',
          borderRadius: 20,
          padding: 20,
          boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 18 }}>
          <div>
            <h3 style={{ margin: 0, color: '#f1cf7a', fontSize: 22, fontFamily: '"Cinzel", serif' }}>{copy.title}</h3>
            <p style={{ margin: '6px 0 0', color: '#cdb992', fontSize: 14, lineHeight: 1.5 }}>{copy.subtitle}</p>
            <p style={{ margin: '10px 0 0', color: '#8f7a5a', fontSize: 12 }}>
              {copy.current}: <strong style={{ color: '#f4ddb3' }}>{accessLabel}</strong>
            </p>
            {!user && (
              <p style={{ margin: '8px 0 0', color: '#f3c17d', fontSize: 12 }}>{copy.signIn}</p>
            )}
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#8f7a5a', cursor: 'pointer', fontSize: 14 }}
          >
            {copy.close}
          </button>
        </div>

        {error && (
          <p style={{ margin: '0 0 14px', color: '#f3a08c', fontSize: 12 }}>{error}</p>
        )}

        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <PlanCard
            title={`${copy.pro} · ${copy.monthly}`}
            description={copy.proDescription}
            accent="rgba(110, 192, 255, 0.7)"
            onPrimary={user && !busy ? () => onCheckout?.({ plan: 'pro_individual', interval: 'monthly' }) : null}
            primaryLabel={busy ? 'Loading…' : copy.choose}
          />
          <PlanCard
            title={`${copy.pro} · ${copy.yearly}`}
            description={copy.proDescription}
            accent="rgba(110, 192, 255, 0.7)"
            badges={[copy.yearlySave]}
            onPrimary={user && !busy ? () => onCheckout?.({ plan: 'pro_individual', interval: 'yearly' }) : null}
            primaryLabel={busy ? 'Loading…' : copy.choose}
          />
          <PlanCard
            title={`${copy.teacher} · ${copy.monthly}`}
            description={copy.teacherDescription}
            accent="rgba(226, 174, 86, 0.78)"
            onPrimary={user && !busy ? () => onCheckout?.({ plan: 'pro_teacher', interval: 'monthly' }) : null}
            primaryLabel={busy ? 'Loading…' : copy.choose}
          />
          <PlanCard
            title={`${copy.teacher} · ${copy.yearly}`}
            description={copy.teacherDescription}
            accent="rgba(226, 174, 86, 0.78)"
            badges={[copy.yearlySave]}
            onPrimary={user && !busy ? () => onCheckout?.({ plan: 'pro_teacher', interval: 'yearly' }) : null}
            primaryLabel={busy ? 'Loading…' : copy.choose}
          />
          <PlanCard
            title={copy.business}
            description={copy.businessDescription}
            accent="rgba(120, 224, 160, 0.72)"
            onPrimary={() => window.open('mailto:hello@alvaroga.com?subject=Hanzi%20Samurai%20Business', '_blank', 'noopener')}
            primaryLabel={copy.contact}
          />
        </div>

        {user && onManageSubscription && (
          <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={busy ? undefined : onManageSubscription}
              style={{
                borderRadius: 12,
                border: '1px solid rgba(212,168,82,0.25)',
                background: 'rgba(0,0,0,0.16)',
                color: '#f4ddb3',
                fontSize: 13,
                fontWeight: 700,
                padding: '10px 12px',
                cursor: 'pointer',
              }}
            >
              {copy.manage}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
