import credits from '@/lib/credits.json';
import { getT, pageMeta, type PageProps } from '@/lib/page';

export const generateMetadata = ({ params }: PageProps) => pageMeta(params, 'credits/', (t) => ({ title: t.meta.credits }), false);
export default async function Page({ params }: PageProps) {
  const { t } = await getT(params);
  return (
    <div className="wrap credits"><header className="page-head"><h1>{t.credits.title}</h1><p>{t.credits.text} {t.credits.edited}</p></header>
      <ul dir="ltr" lang="en">{credits.map((c) => <li key={c.page || `${c.title}${c.by}`}>{c.page ? <a className="text-link" href={c.page} target="_blank" rel="noopener noreferrer">{c.title}</a> : <span>{c.title}</span>}<span>{c.by}</span>{c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license">{c.license}</a> : <span>{c.license}</span>}</li>)}</ul></div>
  );
}
