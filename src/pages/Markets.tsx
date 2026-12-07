import MarketList from '../components/market/MarketList';
import StockDetail from '../components/market/StockDetail';

export default function Markets({ ticker }: { ticker?: string }) {
  return ticker ? <StockDetail key={ticker} ticker={ticker} /> : <MarketList />;
}
