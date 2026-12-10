import { LegalDraftBanner, PageHeader } from '@/components/ui';

export const metadata = { title: 'Community guidelines' };

export default function Guidelines() {
  return (
    <article className="wrap max-w-3xl py-10 [&_h2]:mt-10 [&_h2]:text-2xl [&_li]:mt-1 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <PageHeader eyebrow="Community" title="Community guidelines">How we keep campus commerce friendly and safe.</PageHeader>
      <LegalDraftBanner />
      <h2>Be honest</h2>
      <ul><li>Describe items and services accurately, with your own photos.</li><li>Show real prices; don’t change the deal in private messages.</li><li>Only review things you actually bought or booked.</li></ul>
      <h2>Be respectful</h2>
      <ul><li>No harassment, hate speech, threats or unwanted contact.</li><li>Keep conversations in UniHub so there’s a record if something goes wrong.</li></ul>
      <h2>Not allowed on UniHub</h2>
      <ul>
        <li>Alcohol, tobacco and vape products, drugs and drug paraphernalia, weapons.</li>
        <li>Academic dishonesty: writing assignments or sitting exams for others.</li>
        <li>Counterfeit goods, stolen items, prescription medicines, and anything illegal in Malaysia.</li>
        <li>Services requiring a professional licence the seller doesn’t hold.</li>
        <li>[Full prohibited list to be confirmed by the founders and legal review.]</li>
      </ul>
      <h2>Food sellers</h2>
      <ul><li>List common allergens (nuts, dairy, eggs, gluten, seafood) in the description.</li><li>Follow your campus’s rules for cooking and selling food.</li></ul>
      <h2>Safety when meeting</h2>
      <ul><li>Meet in public campus locations. Don’t share passwords or one-time codes with anyone.</li><li>Never pay outside the payment methods shown on the listing.</li></ul>
      <h2>Reporting</h2>
      <p className="mt-3">Use “Report” on any listing, business, review or message. Campus moderators review reports and can remove listings, hide reviews or suspend accounts.</p>
    </article>
  );
}
