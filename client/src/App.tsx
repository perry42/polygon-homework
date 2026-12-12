import { MapDataPanel } from './components/MapDataPanel';
import { MapPanel } from './components/MapPanel';
import { ObjectsPanel } from './components/ObjectsPanel';
import { PolygonPanel } from './components/PolygonPanel';

export function App() {
  return (
    <main className="app">
      <MapPanel />
      <div className="app__side">
        <PolygonPanel />
        <ObjectsPanel />
        <MapDataPanel />
      </div>
    </main>
  );
}
