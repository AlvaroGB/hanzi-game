import React, { useEffect, useState } from 'react';
import { DISPLAY_PRICES } from '../utils/access.js';

function getCopy(uiLanguage) {
  if (uiLanguage === 'spanish') {
    return {
      title: 'Planes',
      subtitle: 'Compara Free, Monthly y Yearly de un vistazo. El anual queda como la opción clara para quien quiere continuidad.',
      current: 'Estado actual',
      signIn: 'Inicia sesión para comprar un plan.',
      close: 'Cerrar',
      choose: 'Elegir plan',
      manage: 'Gestionar suscripción',
      contact: 'Contactar ventas',
      comparisonTitle: 'Tres caminos, una comparación clara',
      comparisonBody: 'La mayoría solo necesita esto: empezar gratis, probar un mes o comprometerse con el anual.',
      advancedToggleClosed: 'Ver opciones Teacher & Business',
      advancedToggleOpen: 'Ocultar opciones Teacher & Business',
      advancedTitle: 'Opciones para docentes y centros',
      advancedBody: 'Déjalas en segundo plano hasta que realmente las necesites.',
      free: 'Free',
      freeDescription: '1 Smart Training al día. El radar se ve, pero free practice queda bloqueado.',
      monthly: 'Monthly',
      monthlyDescription: 'Acceso completo sin compromiso. Ideal para probar un mes intenso.',
      yearly: 'Yearly',
      yearlyDescription: 'Todo Pro, coste mensual mucho más bajo y la opción pensada para la mayoría.',
      teacherMonthly: 'Teacher Mensual',
      teacherYearly: 'Teacher Anual',
      teacherDescription: 'Todo Pro + clases, panel docente y hasta 30 alumnos activos.',
      business: 'Business',
      businessDescription: 'Para academias y empresas que necesitan varios docentes o más volumen.',
      mostPopular: 'Más elegido',
      bestValue: 'Mejor valor',
      recommended: 'Recomendado',
      keepFree: 'Seguir en Free',
      from: 'desde',
      businessSeatsTail: 'para 250 alumnos activos',
      features: {
        free: [
          '1 Smart Training al día',
          'Radar visible para ver tus puntos débiles',
          'Progreso y hábito diario guardados',
        ],
        monthly: [
          'Smart Training ilimitado',
          'Free practice del radar desbloqueado',
          'Ideal para un mes intensivo',
        ],
        yearly: [
          'Todo lo de Pro',
          'Precio mensual mucho más bajo',
          'La opción más simple para estudiar todo el año',
        ],
        teacher: [
          'Todo Pro incluido',
          'Panel docente y clases',
          'Hasta 30 alumnos activos',
        ],
        business: [
          'Para varios docentes o sedes',
          'Más volumen de alumnos',
          'Compra y despliegue por contacto',
        ],
      },
    };
  }

  return {
    title: 'Plans',
    subtitle: 'Compare Free, Monthly, and Yearly at a glance. The annual plan should feel like the obvious choice for committed learners.',
    current: 'Current access',
    signIn: 'Sign in to buy a plan.',
    close: 'Close',
    choose: 'Choose plan',
    manage: 'Manage subscription',
    contact: 'Contact sales',
    comparisonTitle: 'Three plans, one clean comparison',
    comparisonBody: 'This is what most people need: start free, go monthly, or commit to yearly.',
    advancedToggleClosed: 'Teacher & Business options',
    advancedToggleOpen: 'Hide Teacher & Business options',
    advancedTitle: 'Teacher and business plans',
    advancedBody: 'Keep these in the background until someone actually needs institutional access.',
    free: 'Free',
    freeDescription: '1 Smart Training a day. The radar stays visible, but free practice is locked.',
    monthly: 'Monthly',
    monthlyDescription: 'Full access with maximum flexibility. Great for a focused month.',
    yearly: 'Yearly',
    yearlyDescription: 'Everything in Pro at a much lower monthly cost. Designed to be the default choice.',
    teacherMonthly: 'Teacher Monthly',
    teacherYearly: 'Teacher Yearly',
    teacherDescription: 'Everything in Pro plus classes, teacher dashboard, and up to 30 active students.',
    business: 'Business',
    businessDescription: 'For schools and companies that need multiple teachers or higher seat volumes.',
    mostPopular: 'Most popular',
    bestValue: 'Best value',
    recommended: 'Recommended',
    keepFree: 'Stay on Free',
    from: 'from',
    businessSeatsTail: 'for 250 active students',
    features: {
      free: [
        '1 Smart Training each day',
        'See the radar and where you are weakest',
        'Progress and daily habit tracking included',
      ],
      monthly: [
        'Unlimited Smart Training',
        'Radar free practice unlocked',
        'Best for a focused month',
      ],
      yearly: [
        'Everything in Pro',
        'Much lower monthly cost',
        'The easiest long-term choice',
      ],
      teacher: [
        'Everything in Pro',
        'Classes and teacher dashboard',
        'Up to 30 active students',
      ],
      business: [
        'For multiple teachers or locations',
        'Higher student volume',
        'Sales-led setup and purchasing',
      ],
    },
  };
}

function PlanCard({
  title,
  description,
  price,
  cadence,
  meta,
  features = [],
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

      <div
        style={{
          display: 'grid',
          gap: 8,
          padding: '12px 0 2px',
          borderTop: `1px solid ${recommended ? 'rgba(255,240,200,0.12)' : 'rgba(255,255,255,0.08)'}`,
        }}
      >
        {features.map((feature) => (
          <div key={feature} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <span style={{ color: recommended ? '#f0c45d' : accent, fontSize: 13, lineHeight: 1.2 }}>✦</span>
            <span style={{ color: '#ead8b4', fontSize: 13, lineHeight: 1.45 }}>{feature}</span>
          </div>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 4 }} />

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
  const [showAdvancedPlans, setShowAdvancedPlans] = useState(false);

  useEffect(() => {
    if (isOpen) setShowAdvancedPlans(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const copy = getCopy(uiLanguage);
  const hasPaidPlan = accessLabel && accessLabel !== 'Free';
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
      features: copy.features.free,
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
      features: copy.features.monthly,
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
      features: copy.features.yearly,
      badge: copy.recommended,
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
      features: copy.features.teacher,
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
      features: copy.features.teacher,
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
      features: copy.features.business,
      primaryLabel: copy.contact,
      onPrimary: () => window.open('mailto:hello@alvaroga.com?subject=Hanzi%20Samurai%20Business', '_blank', 'noopener'),
    },
  ];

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
            <div style={{ color: '#fff1cb', fontSize: 22, fontWeight: 800, marginBottom: 6 }}>{copy.comparisonTitle}</div>
            <div style={{ color: '#b99d73', fontSize: 13, lineHeight: 1.55, maxWidth: 560 }}>{copy.comparisonBody}</div>
          </div>
          <div
            style={{
              alignSelf: 'stretch',
              minWidth: 210,
              padding: '14px 16px',
              borderRadius: 18,
              border: '1px solid rgba(212,168,82,0.16)',
              background: 'linear-gradient(180deg, rgba(27,18,11,0.92) 0%, rgba(15,10,6,0.96) 100%)',
            }}
          >
            <div style={{ color: '#f4ddb3', fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
              {copy.current}
            </div>
            <div style={{ color: '#fff1cb', fontSize: 20, fontWeight: 800, marginBottom: 8 }}>
              {accessLabel}
            </div>
            <div style={{ color: '#a98f69', fontSize: 12, lineHeight: 1.5 }}>
              {user ? (hasPaidPlan ? copy.manage : copy.comparisonBody) : copy.signIn}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', alignItems: 'stretch' }}>
          {learnerCards.map((card) => (
            <PlanCard key={card.title} {...card} />
          ))}
        </div>

        <div style={{ marginTop: 18 }}>
          <button
            onClick={() => setShowAdvancedPlans((current) => !current)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              padding: '14px 16px',
              borderRadius: 16,
              border: '1px solid rgba(212,168,82,0.18)',
              background: 'rgba(0,0,0,0.18)',
              color: '#f4ddb3',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: '0.03em',
            }}
          >
            <span>{showAdvancedPlans ? copy.advancedToggleOpen : copy.advancedToggleClosed}</span>
            <span style={{ color: '#caa45b', fontSize: 18, lineHeight: 1 }}>{showAdvancedPlans ? '−' : '+'}</span>
          </button>
        </div>

        {showAdvancedPlans && (
          <div style={{ marginTop: 18 }}>
            <div style={{ marginBottom: 12 }}>
              <div style={{ color: '#fff1cb', fontSize: 20, fontWeight: 800, marginBottom: 6 }}>{copy.advancedTitle}</div>
              <div style={{ color: '#b99d73', fontSize: 13, lineHeight: 1.55, maxWidth: 560 }}>{copy.advancedBody}</div>
            </div>
            <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', alignItems: 'stretch' }}>
              {teacherCards.map((card) => (
                <PlanCard key={card.title} {...card} />
              ))}
            </div>
          </div>
        )}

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
