import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import StrategyEditor from './pages/StrategyEditor';
import Alerts from './pages/Alerts';
import OrderBook from './pages/OrderBook';
import Blockchain from './pages/Blockchain';
import Lightning from './pages/Lightning';
import Compliance from './pages/Compliance';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/strategy" element={<StrategyEditor />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/orderbook" element={<OrderBook />} />
        <Route path="/blockchain" element={<Blockchain />} />
        <Route path="/lightning" element={<Lightning />} />
        <Route path="/compliance" element={<Compliance />} />
      </Routes>
    </Layout>
  );
}
