import { useState } from 'react';
import { LAB_CATEGORIES } from '../data/labValues';

export function LabValuesPanel() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-sm usmle-lab-toggle"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Hide labs' : 'Lab values'}
      </button>

      {open && (
        <div className="card usmle-lab-panel">
          <h4>USMLE Laboratory Reference</h4>
          <p className="meta">Common reference ranges for Step 1, 2 CK, and Step 3</p>
          <div className="usmle-lab-categories">
            {LAB_CATEGORIES.map((cat) => (
              <details key={cat.label} className="usmle-lab-category">
                <summary>{cat.label}</summary>
                <table className="usmle-lab-table">
                  <thead>
                    <tr>
                      <th>Test</th>
                      <th>Reference Range</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cat.values.map((v) => (
                      <tr key={v.name}>
                        <td>{v.name}</td>
                        <td>{v.range}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
