import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// import { initPush } from './push';

function Root() {
  // useEffect(() => {
  //   initPush(); // register for push notifications on startup
  // }, []);

  return <App />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
