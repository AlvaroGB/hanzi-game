import React, { useEffect, useState } from 'react';
import { DISPLAY_PRICES } from '../utils/access.js';

function getCopy(uiLanguage) {
  if (uiLanguage === 'spanish') {
    return {
      title: 'Planes',
      subtitle: 'Empieza gratis, pasa a Pro cuando quieras y deja el plan anual como la opción más fácil de elegir.',
      current: 'Estado actual',
      signIn: 'Inicia sesión para comprar un plan.',
      close: 'Cerrar',
      choose: 'Elegir plan',
      manage: 'Gestionar suscripción',
      contact: 'Contactar ventas',
      tabs: {
        learners: 'Estudiantes',
        teachers: 'Profesores',
      },
      learnersTitle: 'Para estudiantes',
      learnersBody: 'Entrena a diario, desbloquea el radar y convierte el hábito en progreso real.',
      teachersTitle: 'Para docentes y centros',
      teachersBody: 'Clases, seguimiento de alumnos y herramientas docentes sin meter el catálogo enterprise en medio.',
      free: 'Free',
      freeDescription: '1 Smart Training al día. El radar se ve, pero free practice queda bloqueado.',
      monthly: 'Pro Mensual',
      monthlyDescription: 'Acceso completo sin compromiso. Ideal para probar un mes intenso.',
      yearly: 'Pro Anual',
      yearlyDescription: 'Todo Pro, coste mensual mucho más bajo y la opción pensada para la mayoría.',
      teacherMonthly: 'Teacher Mensual',
      teacherYearly: 'Teacher Anual',
      teacherDescription: 'Todo Pro + clases, panel docente y hasta 30 alumnos activos.',
      business: 'Business',
      businessDescription: 'Para academias y empresas que necesitan varios docentes o más volumen.',
      mostPopular: 'Más elegido',
      bestValue: 'Mejor valor',
      keepFree: 'Seguir en Free',
      from: 'desde',
      businessSeatsTail: 'para 250 alumnos activos',
    };
  }

  return {
    title: 'Plans',
    subtitle: 'Start free, upgrade anytime, and make the annual plan the easy choice for serious learners.',
    current: 'Current access',
    signIn: 'Sign in to buy a plan.',
    close: 'Close',
    choose: 'Choose plan',
    manage: 'Manage subscription',
    contact: 'Contact sales',
    tabs: {
      learners: 'Learners',
      teachers: 'Teachers',
    },
    learnersTitle: 'For learners',
    learnersBody: 'Build a daily habit, unlock the radar, and make the annual plan feel like the obvious move.',
    teachersTitle: 'For teachers and schools',
    teachersBody: 'Classes, roster visibility, and teaching tools without forcing enterprise complexity into the default view.',
    free: 'Free',
    freeDescription: '1 Smart Training a day. The radar stays visible, but free practice is locked.',
    monthly: 'Pro Monthly',
    monthlyDescription: 'Full access with maximum flexibility. Great for a focused month.',
    yearly: 'Pro Yearly',
    yearlyDescription: 'Everything in Pro at a much lower monthly cost. Designed to be the default choice.',
    teacherMonthly: 'Teacher Monthly',
    teacherYearly: 'Teacher Yearly',
    teacherDescription: 'Everything in Pro plus classes, teacher dashboard, and up to 30 active students.',
    business: 'Business',
    businessDescription: 'For schools and companies that need multiple teachers or higher seat volumes.',
    mostPopular: 'Most popular',
    bestValue: 'Best value',
    keepFree: 'Stay on Free',
    from: 'from',
    businessSeatsTail: 'for 250 active students',
  };
}

function AudienceToggle({ audience, onChange, copy }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        padding: 4,
        borderRadius: 999,
        background: 'rgba(0,0,0,0.18)',
        border: '1px solid rgba(212,168,82,0.18)',
        gap: 4,
      }}
    >
      {['learners', 'teachers'].map((value) => {
        const active = audience === value;
        return (
          <button
            key={value}
            onClick={() => onChange(value)}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '9px 14px',
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              color: active ? '#1b120b' : '#d8c199',
              background: active ? 'linear-gradient(135deg, #f0c45d 0%, #c99134 100%)' : 'transparent',
            }}
          >
            {copy.tabs[value]}
          </button>
        );
      })}
    </div>
  );
}

function PlanCard({
  title,
  description,
  price,
  cadence,
  meta,
  accent,
  badge,
  recommended = false,
  muted = false,
  primaryLabel,
  onPrimary,
}) {
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        minHeight: recommended ? 320 : 280,
        padding: recommended ? '22px 20px 20px' : '18px 18px 16px',
        borderRadius: 22,
        background: muted
          ? 'linear-gradient(180deg, rgba(33,22,15,0.9) 0%, rgba(15,10,6,0.95) 100%)'
          : recommended
            ? 'linear-gradient(180deg, rgba(83,53,15,0.98) 0%, rgba(31,18,8,0.98) 100%)'
            : 'linear-gradient(180deg, rgba(34,23,16,0.96) 0%, rgba(15,10,6,0.98) 100%)',
        border: recommended ? `1px solid ${accent}` : `1px solid ${muted ? 'rgba(255,255,255,0.08)' : `${accent}88`}`,
        boxShadow: recommended
          ? '0 28px 80px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,240,200,0.08)'
          : '0 18px 48px rgba(0,0,0,0.22)',
        transform: recommended ? 'translateY(-6px)' : 'none',
      }}
    >
      {badge && (
        <div
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            borderRadius: 999,
            padding: '5px 10px',
            background: recommended ? '#f0c45d' : 'rgba(255,255,255,0.06)',
            color: recommended ? '#24160b' : '#f4ddb3',
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
          }}
        >
          {badge}
        </div>
      )}

      <div style={{ paddingRight: badge ? 86 : 0 }}>
        <div style={{ color: '#fff1cb', fontSize: recommended ? 22 : 19, fontWeight: 800, lineHeight: 1.05 }}>
          {title}
        </div>
        <p style={{ margin: '10px 0 0', color: '#d9c29a', fontSize: 13, lineHeight: 1.55 }}>
          {description}
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
          <span style={{ color: '#fff1cb', fontSize: recommended ? 40 : 32, fontWeight: 900, letterSpacing: '-0.04em' }}>
            {price}
          </span>
          {cadence && <span style={{ color: '#b89f73', fontSize: 13, fontWeight: 600 }}>{cadence}</span>}
        </div>
        {meta && (
          <div style={{ color: recommended ? '#f4ddb3' : '#8f7a5a', fontSize: 12, lineHeight: 1.5, fontWeight: recommended ? 700 : 600 }}>
            {meta}
          </div>
        )}
      </div>

      <div style={{ flex: 1 }} />

      {onPrimary && (
        <button
          onClick={onPrimary}
          style={{
            borderRadius: 14,
            border: recommended ? '1px solid rgba(255,255,255,0.14)' : `1px solid ${accent}`,
            background: recommended
              ? 'linear-gradient(135deg, #f0c45d 0%, #c99134 100%)'
              : muted
                ? 'rgba(255,255,255,0.04)'
                : `linear-gradient(135deg, ${accent}2f 0%, ${accent}18 100%)`,
            color: recommended ? '#1b120b' : '#f9e6bf',
            fontSize: 14,
            fontWeight: 900,
            padding: '12px 14px',
            cursor: 'pointer',
            letterSpacing: recommended ? '0.04em' : '0.02em',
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
  const [audience, setAudience] = useState('learners');

  useEffect(() => {
    if (isOpen) setAudience('learners');
  }, [isOpen]);

  if (!isOpen) return null;

  const copy = getCopy(uiLanguage);
  const free = DISPLAY_PRICES.free;
  const individualMonthly = DISPLAY_PRICES.pro_individual_monthly;
  const individualYearly = DISPLAY_PRICES.pro_individual_yearly;
  const teacherMonthly = DISPLAY_PRICES.pro_teacher_monthly;
  const teacherYearly = DISPLAY_PRICES.pro_teacher_yearly;
  const business100 = DISPLAY_PRICES.business_100;
  const business250 = DISPLAY_PRICES.business_250;

  const learnerCards = [
    {
      title: copy.free,
      description: copy.freeDescription,
      accent: 'rgba(138,117,96,0.55)',
      price: free.amount,
      cadence: free.cadence,
      meta: `${free.sessions} · ${free.note}`,
      primaryLabel: copy.keepFree,
      onPrimary: onClose,
      muted: true,
    },
    {
      title: copy.monthly,
      description: copy.monthlyDescription,
      accent: 'rgba(113, 191, 255, 0.78)',
      price: individualMonthly.amount,
      cadence: individualMonthly.cadence,
      meta: individualMonthly.note,
      primaryLabel: busy ? 'Loading…' : copy.choose,
      onPrimary: user && !busy ? () => onCheckout?.({ plan: 'pro_individual', interval: 'monthly' }) : null,
    },
    {
      title: copy.yearly,
      description: copy.yearlyDescription,
      accent: 'rgba(240, 196, 93, 0.9)',
      price: individualYearly.amount,
      cadence: individualYearly.cadence,
      meta: `${individualYearly.equivalent} · ${individualYearly.savings}`,
      badge: copy.mostPopular,
      recommended: true,
      primaryLabel: busy ? 'Loading…' : copy.choose,
      onPrimary: user && !busy ? () => onCheckout?.({ plan: 'pro_individual', interval: 'yearly' }) : null,
    },
  ];

  const teacherCards = [
    {
      title: copy.teacherMonthly,
      description: copy.teacherDescription,
      accent: 'rgba(226, 174, 86, 0.82)',
      price: teacherMonthly.amount,
      cadence: teacherMonthly.cadence,
      meta: teacherMonthly.seats,
      primaryLabel: busy ? 'Loading…' : copy.choose,
      onPrimary: user && !busy ? () => onCheckout?.({ plan: 'pro_teacher', interval: 'monthly' }) : null,
    },
    {
      title: copy.teacherYearly,
      description: copy.teacherDescription,
      accent: 'rgba(226, 174, 86, 0.92)',
      price: teacherYearly.amount,
      cadence: teacherYearly.cadence,
      meta: `${teacherYearly.seats} · ${teacherYearly.equivalent} · ${teacherYearly.savings}`,
      badge: copy.bestValue,
      recommended: true,
      primaryLabel: busy ? 'Loading…' : copy.choose,
      onPrimary: user && !busy ? () => onCheckout?.({ plan: 'pro_teacher', interval: 'yearly' }) : null,
    },
    {
      title: copy.business,
      description: copy.businessDescription,
      accent: 'rgba(120, 224, 160, 0.76)',
      price: business100.amount,
      cadence: business100.cadence,
      meta: `${business100.seats} · ${copy.from} ${business250.amount}${business250.cadence} ${copy.businessSeatsTail}`,
      primaryLabel: copy.contact,
      onPrimary: () => window.open('mailto:hello@alvaroga.com?subject=Hanzi%20Samurai%20Business', '_blank', 'noopener'),
    },
  ];

  const activeTitle = audience === 'learners' ? copy.learnersTitle : copy.teachersTitle;
  const activeBody = audience === 'learners' ? copy.learnersBody : copy.teachersBody;
  const activeCards = audience === 'learners' ? learnerCards : teacherCards;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center px-4"
      style={{ background: 'rgba(14,9,5,0.82)', backdropFilter: 'blur(5px)' }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(1020px, 100%)',
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'linear-gradient(180deg, #26180f 0%, #130d08 100%)',
          border: '1px solid rgba(212,168,82,0.3)',
          borderRadius: 24,
          padding: 22,
          boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 18 }}>
          <div style={{ maxWidth: 640 }}>
            <h3 style={{ margin: 0, color: '#f1cf7a', fontSize: 28, fontFamily: '"Cinzel", serif', lineHeight: 1.05 }}>{copy.title}</h3>
            <p style={{ margin: '8px 0 0', color: '#cdb992', fontSize: 14, lineHeight: 1.6 }}>{copy.subtitle}</p>
            <p style={{ margin: '12px 0 0', color: '#8f7a5a', fontSize: 12 }}>
              {copy.current}: <strong style={{ color: '#f4ddb3' }}>{accessLabel}</strong>
            </p>
            {!user && <p style={{ margin: '8px 0 0', color: '#f3c17d', fontSize: 12 }}>{copy.signIn}</p>}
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

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 14,
            marginBottom: 18,
          }}
        >
          <div>
            <div style={{ color: '#fff1cb', fontSize: 20, fontWeight: 800, marginBottom: 6 }}>{activeTitle}</div>
            <div style={{ color: '#b99d73', fontSize: 13, lineHeight: 1.55, maxWidth: 520 }}>{activeBody}</div>
          </div>
          <AudienceToggle audience={audience} onChange={setAudience} copy={copy} />
        </div>

        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', alignItems: 'stretch' }}>
          {activeCards.map((card) => (
            <PlanCard key={card.title} {...card} />
          ))}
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
