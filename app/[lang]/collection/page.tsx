import { Collection } from '@/components/Collection';
import { getT, pageMeta, type PageProps } from '@/lib/page';

export const generateMetadata = ({ params }: PageProps) => pageMeta(params, 'collection/', (t) => ({ title: t.meta.collection, description: t.collection.text }));
export default async function Page({ params }: PageProps) {
  const { t } = await getT(params);
  return <div className="wrap collection"><header className="page-head"><h1>{t.collection.title}</h1><p>{t.collection.text}</p></header><Collection /></div>;
}
