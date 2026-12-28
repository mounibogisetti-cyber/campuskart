import { useParams, Link } from 'react-router-dom';

const CONTENT: Record<string, { title: string; subtitle: string; sections: { heading: string; body: string }[] }> = {
  about: {
    title: 'About CampusKart',
    subtitle: 'Everything campus needs. One marketplace.',
    sections: [
      {
        heading: 'Built for student communities',
        body: 'CampusKart helps college students pass on calculators, lab coats, electronics, furniture, appliances, and textbooks within a verified campus network instead of letting useful items go unused.',
      },
      {
        heading: 'Buy, sell, rent, or exchange',
        body: 'Not every item needs to be purchased new. Students can buy pre-owned essentials, rent lab coats or appliances for a single semester, or swap items directly with fellow students.',
      },
    ],
  },
  contact: {
    title: 'Contact CampusKart',
    subtitle: 'Questions, campus onboarding requests, or moderation support.',
    sections: [
      {
        heading: 'Add your college domain',
        body: 'Administrators can approve new university email domains from the CampusKart Admin Dashboard so students can verify and publish listings immediately.',
      },
      {
        heading: 'Safety and moderation',
        body: 'To report a suspicious listing or misleading description, open the listing page and use the Report Listing action so moderators can review it promptly.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How CampusKart protects student account information.',
    sections: [
      {
        heading: 'Private contact details stay isolated',
        body: 'Email addresses and optional phone numbers are stored in a restricted private Firestore subcollection accessible only to the account owner and verified administrators.',
      },
      {
        heading: 'Conversations remain private',
        body: 'Direct messages are restricted strictly to the two participating students on a conversation thread.',
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    subtitle: 'Community expectations for safe student trading.',
    sections: [
      {
        heading: 'Verified publishing',
        body: 'Only students with verified campus emails or administrator approval may publish marketplace listings.',
      },
      {
        heading: 'In-person inspection and payment',
        body: 'Online payment processing is disabled for this release. Always inspect items in person in a safe, well-lit campus location before transferring funds.',
      },
    ],
  },
};

export function InfoPage() {
  const { page = 'about' } = useParams();
  const data = CONTENT[page] || CONTENT.about;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <Link to="/" className="text-sm text-[#14532D] font-medium hover:underline">
        ← Back to home
      </Link>
      <h1 className="mt-4 font-display text-3xl font-semibold text-slate-900">{data.title}</h1>
      <p className="mt-2 text-base text-slate-600">{data.subtitle}</p>
      <div className="mt-8 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {data.sections.map((s) => (
          <section key={s.heading} className="p-6 sm:p-8">
            <h2 className="font-display text-lg font-semibold text-slate-900">{s.heading}</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
