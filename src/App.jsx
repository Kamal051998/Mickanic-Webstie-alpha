import { useEffect } from 'react';
import { registerPush } from './push';
import './App.css';
import Pages from '@/pages/index.jsx';
import { Toaster } from '@/components/ui/toaster';

function App() {
  useEffect(() => {
    registerPush(); // 👈 runs once when app starts
  }, []);

  return (
    <>
      <Pages />
      <Toaster />
    </>
  );
}

export default App;
