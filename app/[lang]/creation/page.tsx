import { Creation } from '@/components/Creation';
import { pageMeta, type PageProps } from '@/lib/page';

export const generateMetadata = ({ params }: PageProps) => pageMeta(params, 'creation/', (t) => ({ title: t.meta.creation }), false);
export default function Page() { return <Creation />; }
