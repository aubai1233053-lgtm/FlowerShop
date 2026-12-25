import { Studio } from '@/components/studio/Studio';
import { pageMeta, type PageProps } from '@/lib/page';

export const generateMetadata = ({ params }: PageProps) => pageMeta(params, 'create/', (t) => ({ title: t.meta.create }));
export default function Page() { return <Studio />; }
