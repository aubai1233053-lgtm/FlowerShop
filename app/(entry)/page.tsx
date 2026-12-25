/** The bare address picks a language: the last one chosen, then the browser's, then English. */
const pick = `(function(){var l='en';try{l=localStorage.getItem('efs-lang')||((navigator.languages||[navigator.language]).some(function(x){return /^ar/i.test(x)})&&!/^en/i.test(navigator.language)?'ar':'en')}catch(e){}location.replace('/'+(l==='ar'?'ar':'en')+'/')})()`;

export default function Entry() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeContent: 'center', textAlign: 'center', gap: 24 }}>
      <script dangerouslySetInnerHTML={{ __html: pick }} />
      <p style={{ fontSize: 28, margin: 0 }}>Elegant Flower Shop</p>
      <p style={{ margin: 0, display: 'flex', gap: 32, justifyContent: 'center' }}>
        <a href="/en/" style={{ color: 'inherit' }}>English</a>
        <a href="/ar/" lang="ar" style={{ color: 'inherit' }}>العربية</a>
      </p>
    </main>
  );
}
