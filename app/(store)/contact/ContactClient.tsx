'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { SocialIcon } from '@/components/ui/SocialIcon';
import { ToastProvider, useToastHelpers } from '@/components/ui/Toast';
import { submitContactInquiry, subscribeNewsletter } from '@/lib/actions/inquiries';
import type { ContactPageContent } from '@/lib/actions/site-content-types';

interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  newsletter: boolean;
}

interface LiveConciergeMeta {
  phone: string;
  whatsapp: string;
  email: string;
  instagramUrl: string;
}

interface ContactClientProps {
  content: ContactPageContent;
  liveConcierge?: LiveConciergeMeta;
}

const DEFAULT_WHATSAPP_DIGITS = '919704644780';
const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/angelika_fashions?cnvx=NzBlcmx5c29hdzA5';

function formatIndianDisplayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const ten = digits.length >= 10 ? digits.slice(-10) : '9704644780';
  return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}

function normalizeWhatsAppDigits(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (
    !digits ||
    digits === '919876543210' ||
    digits === '917207256690' ||
    digits === '919999999999' ||
    digits === '910000000000'
  ) {
    return DEFAULT_WHATSAPP_DIGITS;
  }
  return digits.length === 10 ? `91${digits}` : digits;
}

function isStaleContactValue(val?: string): boolean {
  if (!val) return true;
  return (
    val.includes('98765 43210') ||
    val.includes('919876543210') ||
    val.includes('87654 32109') ||
    val.includes('72072 56690') ||
    val.includes('917207256690') ||
    val.includes('91XXXXXXXXXX') ||
    val.includes('919999999999')
  );
}

function ContactChannelIcon({ icon }: { icon: string }) {
  if (icon === 'studio') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M12 2L14.8 8.2L21 9.2L16.5 13.6L17.6 19.8L12 16.8L6.4 19.8L7.5 13.6L3 9.2L9.2 8.2L12 2Z" />
      </svg>
    );
  }
  if (icon === 'email') {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
        <path d="M22 6l-10 7L2 6" />
      </svg>
    );
  }
  if (icon === 'whatsapp') {
    return <SocialIcon platform="whatsapp" size="sm" />;
  }
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function ContactContent({ content, liveConcierge }: ContactClientProps) {
  const { success, error: showError } = useToastHelpers();

  const waDigits = normalizeWhatsAppDigits(liveConcierge?.whatsapp || liveConcierge?.phone);
  const displayPhone = formatIndianDisplayPhone(waDigits);
  const telHref = `tel:+${waDigits}`;
  const whatsappDeskHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    'Namaste Angelika Concierge, I would like personal assistance with styling or an order.'
  )}`;
  const conciergeEmail = liveConcierge?.email || 'hello@angelikafashions.com';
  const instagramUrl = liveConcierge?.instagramUrl || DEFAULT_INSTAGRAM_URL;

  const {
    header = {
      badge: 'ANGELIKA COUTURE · CLIENT CONCIERGE',
      title: 'Private Styling & Boutique Concierge',
      description:
        'Whether you are curating a bridal trousseau, seeking bespoke blouse measurements, or tracking an heirloom dispatch—designer Vidhya and our stylists assist you directly.',
    },
    contactOptions = [],
    form = {
      title: 'Request Personal Assistance',
      description: 'Dedicated responses from our styling desk within 2–4 business hours.',
      subjects: [],
      newsletterLabel: "Receive Vidhya's seasonal lookbooks & private trunk show invitations",
      submitButtonText: 'Submit Concierge Request',
      successTitle: 'Concierge Request Logged',
      successDescription:
        'Thank you for writing to Angelika Fashions. A senior stylist will respond personally within 2–4 business hours.',
    },
    quickAnswers = {
      title: 'Boutique Quick Answers',
      faqs: [],
      viewAllText: 'Explore Complete FAQ Guide',
      viewAllLink: '/faq',
    },
    socialProof = {
      title: 'Patron Experiences',
      reviews: [],
    },
    newsletter = {
      title: "Join Vidhya's Inner Circle",
      description:
        'Private previews of handloom saree editions, bridal trunk shows, and seasonal styling notes.',
      buttonText: 'Join Circle',
      placeholder: 'Enter your email address',
    },
  } = content || {};

  const resolvedOptions = (contactOptions || []).map((opt) => {
    const isWa = Boolean(opt.isWhatsApp || opt.icon === 'whatsapp');
    const cleanDetail = isStaleContactValue(opt.detail)
      ? isWa
        ? `Concierge Line: ${displayPhone}\nMon – Sat · 10:30 AM – 7:30 PM IST`
        : opt.detail
      : opt.detail;

    let cleanHref = opt.href || '#contact-form';
    if (cleanHref === '/book-appointment') {
      cleanHref = '#contact-form';
    } else if (isWa && isStaleContactValue(cleanHref)) {
      cleanHref = whatsappDeskHref;
    }

    return {
      ...opt,
      detail: cleanDetail,
      href: cleanHref,
    };
  });

  const [formData, setFormData] = useState<ContactFormData>({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
    newsletter: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterLoading, setNewsletterLoading] = useState(false);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name?.trim()) newErrors['name'] = 'Please enter your full name';
    if (!formData.email?.trim()) newErrors['email'] = 'Email address is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email || ''))
      newErrors['email'] = 'Please enter a valid email address';
    if (!formData.phone?.trim()) newErrors['phone'] = 'Phone or WhatsApp number is required';
    else if (!/^[\d\s\-\+\(\)]{10,}$/.test(formData.phone || ''))
      newErrors['phone'] = 'Please enter a valid 10-digit contact number';
    if (!formData.subject) newErrors['subject'] = 'Please select an inquiry topic';
    if (!formData.message?.trim()) newErrors['message'] = 'Please share a brief message';
    else if (formData.message.trim().length < 20)
      newErrors['message'] = 'Please write at least 20 characters so we can assist you better';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    setSubmitStatus('idle');
    setSubmitError(null);

    try {
      const res = await submitContactInquiry({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        subject: formData.subject,
        message: formData.message.trim(),
        inquiryType: formData.subject || 'general',
        newsletterOptIn: Boolean(formData.newsletter),
      });

      if (!res.success) {
        setSubmitStatus('error');
        const msg = res.error || 'Could not send your message. Please try again.';
        setSubmitError(msg);
        showError('Unable to Send Request', msg);
        return;
      }

      setReferenceId(res.referenceId || null);
      setSubmitStatus('success');
      setFormData({ name: '', email: '', phone: '', subject: '', message: '', newsletter: false });
      success(
        'Concierge Request Logged',
        `Thank you for reaching out. Reference: ${res.referenceId || 'Logged'}.`
      );
    } catch {
      setSubmitStatus('error');
      const msg = 'Network error sending your message. Please try again.';
      setSubmitError(msg);
      showError('Unable to Send Request', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setFormData((prev) => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const quickTopicPresets = (form.subjects || []).slice(0, 4);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1A1A]">
      {/* Editorial Boutique Hero */}
      <section className="relative border-b border-[#E5DDD0] bg-gradient-to-b from-[#F5F0E8] to-[#FAF8F5] py-14 sm:py-20">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <motion.div
            className="max-w-3xl"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <div className="inline-flex items-center gap-2.5 mb-3">
              <span className="h-[1.5px] w-7 bg-[#9E7820]" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#74590E]">
                {header.badge || 'ANGELIKA COUTURE · CLIENT CONCIERGE'}
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-medium text-[#161310] leading-[1.08] tracking-[-0.01em]">
              {header.title}
            </h1>

            {header.description && (
              <p className="mt-4 text-base sm:text-lg text-[#4A433B] leading-relaxed max-w-2xl">
                {header.description}
              </p>
            )}

            {/* Service Commitment & Direct Actions */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href={whatsappDeskHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-[#161310] hover:bg-[#2B251E] text-[#FAF8F5] text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
              >
                <SocialIcon platform="whatsapp" size="sm" />
                <span>WhatsApp Styling Desk</span>
              </a>

              <a
                href={telHref}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#C9BBA4] bg-[#FFFFFF] hover:border-[#74590E] text-[#161310] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                <span>Call {displayPhone}</span>
              </a>

              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#C9BBA4] bg-[#FFFFFF] hover:border-[#74590E] text-[#161310] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                <SocialIcon platform="instagram" size="sm" />
                <span>@angelika_fashions</span>
              </a>
            </div>

            <div className="mt-7 pt-6 border-t border-[#E5DDD0] flex flex-wrap gap-x-8 gap-y-2 text-xs text-[#5C5349]">
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#9E7820]" aria-hidden="true" />
                Mon – Sat · 10:30 AM – 7:30 PM IST
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#9E7820]" aria-hidden="true" />
                Typical Response Within 2–4 Business Hours
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#9E7820]" aria-hidden="true" />
                Pan-India &amp; Worldwide Couture Dispatch
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Elevated Concierge Channel Cards */}
      <section className="py-12 sm:py-14 bg-[#FAF8F5]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid md:grid-cols-3 gap-6">
            {resolvedOptions.map((option, index) => {
              const isWa = Boolean(option.isWhatsApp || option.icon === 'whatsapp');
              const isEmail = option.icon === 'email';
              const openExternal = Boolean(option.href?.startsWith('http'));

              return (
                <motion.article
                  key={option.id || option.title || index}
                  className="p-7 sm:p-8 bg-[#FFFFFF] border border-[#E5DDD0] rounded-2xl hover:border-[#C9A84C] hover:shadow-[0_18px_45px_rgba(22,19,16,0.06)] transition-all duration-300 flex flex-col justify-between"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.08, duration: 0.4 }}
                >
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-11 h-11 rounded-xl bg-[#F3EFEA] border border-[#E5DDD0] flex items-center justify-center text-[#74590E]">
                        <ContactChannelIcon icon={option.icon} />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C7B65]">
                        0{index + 1}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl font-medium text-[#161310] mb-1.5">
                      {option.title}
                    </h2>

                    {option.description && (
                      <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#74590E] mb-4">
                        {option.description}
                      </p>
                    )}

                    {option.detail && (
                      <p className="text-sm text-[#4A433B] whitespace-pre-line leading-relaxed mb-6">
                        {option.detail}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-2">
                    {option.cta && (
                      <a
                        href={option.href || '#contact-form'}
                        target={openExternal ? '_blank' : undefined}
                        rel={openExternal ? 'noopener noreferrer' : undefined}
                        onClick={() => {
                          if ((option.href || '#contact-form') === '#contact-form') {
                            setFormData((prev) => ({
                              ...prev,
                              subject: prev.subject || 'styling',
                            }));
                          }
                        }}
                        className={`w-full min-h-[44px] rounded-full px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 transition-colors ${
                          isWa
                            ? 'bg-[#161310] hover:bg-[#2B251E] text-[#FAF8F5]'
                            : 'border border-[#161310] text-[#161310] hover:bg-[#161310] hover:text-[#FAF8F5]'
                        }`}
                      >
                        {option.cta}
                      </a>
                    )}

                    {isWa && (
                      <a
                        href={telHref}
                        className="w-full min-h-[38px] rounded-full border border-[#DFD7CA] hover:border-[#74590E] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A433B] hover:text-[#161310] inline-flex items-center justify-center transition-colors"
                      >
                        Direct Call · {displayPhone}
                      </a>
                    )}

                    {isEmail && (
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[38px] rounded-full border border-[#DFD7CA] hover:border-[#74590E] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A433B] hover:text-[#161310] inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <SocialIcon platform="instagram" size="sm" />
                        <span>DM on Instagram</span>
                      </a>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Concierge Form & Boutique Guide */}
      <section id="contact-form" className="py-12 sm:py-16 bg-[#F3EFEA] border-t border-[#E5DDD0]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid lg:grid-cols-12 gap-10 items-start">
            {/* Concierge Inquiry Form (7 cols) */}
            <motion.div
              className="lg:col-span-7"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD0] shadow-[0_20px_50px_rgba(22,19,16,0.06)] overflow-hidden">
                <div className="h-[3px] w-full bg-gradient-to-r from-[#C9A84C] via-[#E6C770] to-[#74590E]" aria-hidden="true" />
                <div className="px-6 sm:px-8 pt-7 pb-5 border-b border-[#EFE9DF]">
                  <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#74590E] block mb-1.5">
                    Bespoke Styling Desk
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#161310]">
                    {form.title}
                  </h2>
                  {form.description && (
                    <p className="text-sm text-[#5C5349] mt-1.5">{form.description}</p>
                  )}
                </div>

                <div className="p-6 sm:p-8">
                  {submitStatus === 'success' ? (
                    <motion.div
                      className="text-center py-10 px-4"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                    >
                      <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#065F46]">
                        <svg className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                      <h3 className="font-display text-2xl text-[#161310] mb-2">
                        {form.successTitle || 'Concierge Request Logged'}
                      </h3>
                      {referenceId && (
                        <p className="inline-block px-3 py-1 rounded-full bg-[#FAF8F5] border border-[#E5DDD0] text-xs font-mono text-[#74590E] mb-3">
                          Reference ID: {referenceId}
                        </p>
                      )}
                      <p className="text-sm text-[#5C5349] max-w-md mx-auto mb-6 leading-relaxed">
                        {form.successDescription}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <a
                          href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                            `Namaste Angelika Concierge, I just submitted inquiry ${referenceId || ''} and would love to share look references.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#161310] hover:bg-[#2B251E] text-[#FAF8F5] text-xs font-semibold uppercase tracking-[0.15em] transition-colors"
                        >
                          <SocialIcon platform="whatsapp" size="sm" />
                          <span>Continue on WhatsApp</span>
                        </a>
                        <Button
                          variant="outline"
                          onClick={() => setSubmitStatus('idle')}
                          className="rounded-full"
                        >
                          Send Another Inquiry
                        </Button>
                      </div>
                    </motion.div>
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                      {submitError && (
                        <div
                          role="alert"
                          className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
                        >
                          {submitError}
                        </div>
                      )}

                      {quickTopicPresets.length > 0 && (
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C5349] mb-2">
                            Quick Select Topic
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {quickTopicPresets.map((topic) => {
                              const active = formData.subject === topic.value;
                              return (
                                <button
                                  key={topic.value}
                                  type="button"
                                  onClick={() => {
                                    setFormData((prev) => ({ ...prev, subject: topic.value }));
                                    if (errors['subject']) setErrors((prev) => ({ ...prev, subject: '' }));
                                  }}
                                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#161310] text-[#FAF8F5] border-[#161310]'
                                      : 'bg-[#FAF8F5] text-[#4A433B] border-[#E5DDD0] hover:border-[#74590E]'
                                  }`}
                                >
                                  {topic.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-5">
                        <div>
                          <label htmlFor="name" className="block text-xs font-semibold text-[#2E2924] mb-1.5">
                            Full Name *
                          </label>
                          <Input
                            id="name"
                            name="name"
                            value={formData.name || ''}
                            onChange={handleChange}
                            error={errors['name']}
                            placeholder="e.g. Ananya Deshmukh"
                            autoComplete="name"
                            enterKeyHint="next"
                          />
                        </div>
                        <div>
                          <label htmlFor="email" className="block text-xs font-semibold text-[#2E2924] mb-1.5">
                            Email Address *
                          </label>
                          <Input
                            id="email"
                            name="email"
                            type="email"
                            inputMode="email"
                            spellCheck={false}
                            value={formData.email || ''}
                            onChange={handleChange}
                            error={errors['email']}
                            placeholder="e.g. ananya.deshmukh@gmail.com"
                            autoComplete="email"
                            enterKeyHint="next"
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-5">
                        <div>
                          <label htmlFor="phone" className="block text-xs font-semibold text-[#2E2924] mb-1.5">
                            Mobile / WhatsApp Number *
                          </label>
                          <Input
                            id="phone"
                            name="phone"
                            type="tel"
                            inputMode="tel"
                            value={formData.phone || ''}
                            onChange={handleChange}
                            error={errors['phone']}
                            placeholder="e.g. +91 98201 44510"
                            autoComplete="tel"
                            enterKeyHint="next"
                          />
                        </div>
                        <div>
                          <label htmlFor="subject" className="block text-xs font-semibold text-[#2E2924] mb-1.5">
                            Inquiry Topic *
                          </label>
                          <Select
                            value={formData.subject || ''}
                            onValueChange={(value) => {
                              setFormData((prev) => ({ ...prev, subject: value }));
                              if (errors['subject']) setErrors((prev) => ({ ...prev, subject: '' }));
                            }}
                            error={!!errors['subject']}
                          >
                            <SelectTrigger id="subject">
                              <SelectValue placeholder="Choose consultation or support topic" />
                            </SelectTrigger>
                            <SelectContent>
                              {form.subjects.map((s) => (
                                <SelectItem key={s.value} value={s.value}>
                                  {s.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {errors['subject'] && (
                            <p className="mt-1 text-xs text-[#B91C1C]" role="alert">
                              {errors['subject']}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="message" className="block text-xs font-semibold text-[#2E2924]">
                            How May We Assist You? *
                          </label>
                          <span className="text-[11px] text-[#7A7167]">
                            {formData.message.trim().length}/20+ chars
                          </span>
                        </div>
                        <Textarea
                          id="message"
                          name="message"
                          value={formData.message || ''}
                          onChange={handleChange}
                          error={errors['message']}
                          placeholder="Share your occasion date, preferred silhouette (kurti, saree, lehenga), sizing notes, or order reference..."
                          rows={5}
                          className="resize-y"
                        />
                      </div>

                      <div className="pt-1">
                        <Checkbox
                          id="newsletter"
                          name="newsletter"
                          checked={formData.newsletter || false}
                          onChange={handleChange}
                          label={form.newsletterLabel}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full min-h-[48px] rounded-full bg-[#161310] hover:bg-[#2B251E] active:bg-[#0D0B09] text-[#FAF8F5] text-xs font-bold uppercase tracking-[0.18em] transition-colors cursor-pointer disabled:opacity-65 disabled:cursor-wait flex items-center justify-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-[#C9A84C] animate-spin" aria-hidden="true" />
                            <span>Sending Request...</span>
                          </>
                        ) : (
                          <span>{form.submitButtonText || 'Submit Concierge Request'}</span>
                        )}
                      </button>

                      <p className="text-[11px] text-[#7A7167] text-center">
                        Direct desk: <a href={`mailto:${conciergeEmail}`} className="underline hover:text-[#161310]">{conciergeEmail}</a> &middot; Protected under our{' '}
                        <a href="/privacy" className="underline hover:text-[#161310]">Privacy Policy</a>.
                      </p>
                    </form>
                  )}
                </div>
              </div>
            </motion.div>

            {/* Right Rail: Quick Answers + Patron Voices + Instagram Boutique (5 cols) */}
            <motion.div
              className="lg:col-span-5 space-y-6"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.08 }}
            >
              {quickAnswers && (
                <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD0] p-6 sm:p-7">
                  <h2 className="font-display text-2xl font-medium text-[#161310] mb-4">
                    {quickAnswers.title}
                  </h2>
                  <div className="divide-y divide-[#EFE9DF]">
                    {quickAnswers.faqs.slice(0, 4).map((faq, index) => (
                      <details key={index} className="group py-3.5 first:pt-1 last:pb-1">
                        <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-sm font-medium text-[#161310] hover:text-[#74590E] transition-colors">
                          <span>{faq.q}</span>
                          <span
                            className="text-base text-[#8C7B65] group-open:rotate-45 transition-transform shrink-0"
                            aria-hidden="true"
                          >
                            +
                          </span>
                        </summary>
                        <p className="mt-2.5 text-xs sm:text-sm text-[#5C5349] leading-relaxed">
                          {faq.a}
                        </p>
                      </details>
                    ))}
                  </div>
                  {quickAnswers.viewAllLink && (
                    <div className="mt-5 pt-4 border-t border-[#EFE9DF]">
                      <a
                        href={quickAnswers.viewAllLink}
                        className="w-full min-h-[42px] rounded-full border border-[#C9BBA4] hover:border-[#161310] text-xs font-semibold uppercase tracking-[0.15em] text-[#161310] inline-flex items-center justify-center transition-colors"
                      >
                        {quickAnswers.viewAllText || 'Explore Complete FAQ Guide'}
                      </a>
                    </div>
                  )}
                </div>
              )}

              {socialProof && socialProof.reviews.length > 0 && (
                <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD0] p-6 sm:p-7">
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#74590E] block mb-1">
                    Verified Patrons
                  </span>
                  <h2 className="font-display text-2xl font-medium text-[#161310] mb-4">
                    {socialProof.title}
                  </h2>
                  <div className="space-y-3.5">
                    {socialProof.reviews.map((review, i) => (
                      <div
                        key={i}
                        className="p-4 rounded-xl bg-[#FAF8F5] border border-[#EFE9DF]"
                      >
                        <p className="text-sm text-[#2E2924] italic leading-relaxed">
                          &ldquo;{review.text}&rdquo;
                        </p>
                        <p className="mt-2 text-xs font-semibold text-[#74590E]">
                          — {review.author}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Instagram Boutique Card */}
              <div className="rounded-2xl bg-[#161310] text-[#FAF8F5] p-6 sm:p-7 border border-[#2E2924]">
                <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#C9A84C] block mb-1.5">
                  Boutique Stories &amp; Drops
                </span>
                <h3 className="font-display text-2xl font-medium text-[#FFFFFF]">
                  Follow @angelika_fashions
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#D6CFC5] leading-relaxed">
                  Preview handloom weaves, behind-the-scenes draping sessions, and direct styling reels from designer Vidhya.
                </p>
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 min-h-[42px] w-full rounded-full bg-[#FAF8F5] hover:bg-[#E6C770] text-[#161310] text-xs font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <SocialIcon platform="instagram" size="sm" />
                  <span>Open Instagram Profile</span>
                </a>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Inner Circle Newsletter Strip */}
      {newsletter && (
        <section className="py-14 sm:py-16 bg-[#161310] border-t border-[#2E2924]">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#C9A84C] block mb-2">
              Private Couture Dispatches
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#FFFFFF]">
              {newsletter.title}
            </h2>
            {newsletter.description && (
              <p className="mt-3 text-sm sm:text-base text-[#CFC7BC] max-w-xl mx-auto">
                {newsletter.description}
              </p>
            )}
            <form
              className="mt-7 flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newsletterEmail.trim()) {
                  showError('Email Required', 'Please enter an email address.');
                  return;
                }
                setNewsletterLoading(true);
                try {
                  const res = await subscribeNewsletter({
                    email: newsletterEmail.trim(),
                    source: 'contact_newsletter',
                  });
                  if (!res.success) {
                    showError('Subscription Error', res.error || 'Could not subscribe right now.');
                  } else {
                    setNewsletterEmail('');
                    success('Subscribed', "Welcome to Vidhya's Inner Circle!");
                  }
                } catch {
                  showError('Error', 'Unable to subscribe right now. Please try again.');
                } finally {
                  setNewsletterLoading(false);
                }
              }}
            >
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder={newsletter.placeholder || 'Enter your email address'}
                className="flex-1 min-h-[46px] px-5 py-3 rounded-full bg-[#FFFFFF]/10 border border-[#FFFFFF]/20 text-sm text-[#FFFFFF] placeholder:text-[#9E9589] focus:outline-none focus:border-[#C9A84C]"
              />
              <button
                type="submit"
                disabled={newsletterLoading}
                className="min-h-[46px] px-7 py-3 rounded-full bg-[#C9A84C] hover:bg-[#DFBD62] text-[#161310] text-xs font-bold uppercase tracking-[0.16em] transition-colors cursor-pointer disabled:opacity-60"
              >
                {newsletterLoading ? 'Joining...' : newsletter.buttonText || 'Join Circle'}
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}

export function ContactClient({ content, liveConcierge }: ContactClientProps) {
  return (
    <ToastProvider>
      <ContactContent content={content} liveConcierge={liveConcierge} />
    </ToastProvider>
  );
}
