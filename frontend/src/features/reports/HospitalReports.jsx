import { useState } from 'react';
import { ExternalLink, Moon, Printer, Sun } from 'lucide-react';
import Brand from '../../app/Brand';
import { useTheme } from '../../app/useTheme';
import { getReports } from '../../shared/api';
import { count } from '../../shared/format';
import { DataTable, PageHeading, Panel, ResourceState } from '../../shared/ui';
import { useResource } from '../../shared/useResource';
import './reports.css';

function Source({ url, children }) {
  return <a className="inline-link" href={url} target="_blank" rel="noreferrer">
    {children} <ExternalLink size={14} aria-hidden="true"/>
  </a>;
}

function Surat({ years }) {
  const [year, setYear] = useState(years[0].year);
  const selected = years.find(row => row.year === year);
  const previous = years.find(row => row.year === year - 1);
  const rows = Object.entries(selected.components).sort((a,b) => b[1] - a[1]);
  const maximum = Math.max(...years.map(row => row.total));
  const change = previous && selected.total - previous.total;
  return <Panel title="Government Medical College, Surat" description="Component units issued · Calendar years"
    actions={<Source url={selected.source}>Source table</Source>}>
    <div className="issue-summary">
      <div aria-live="polite">
        <p>Units issued in {year}</p>
        <strong>{count(selected.total)}</strong>
        <p>{previous ? count(Math.abs(change)) + (change < 0 ? ' fewer' : ' more') + ' than ' + previous.year
          : 'First year in this comparison'}</p>
      </div>
      <div className="issue-years" role="group" aria-label="Select issue year">
        {years.map(row => <button key={row.year} aria-pressed={year === row.year} onClick={() => setYear(row.year)}>
          {row.year}
          <span aria-hidden="true"><i style={{width: row.total * 100 / maximum + '%'}}/></span>
          <b>{count(row.total)}</b>
        </button>)}
      </div>
    </div>
    <DataTable rows={rows} label={'Units issued in Surat in ' + year} rowKey={row => row[0]} columns={[
      {name:'Component', render: ([name]) => <strong>{name}</strong>},
      {name:'Units', numeric:true, render: ([, units]) => count(units)},
      {name:'Share', numeric:true, render: ([, units]) => <div className="stock-amount">
        <span className="stock-bar" aria-hidden="true"><i style={{width: units * 100 / selected.total + '%'}}/></span>
        {units && units * 100 / selected.total < .01 ? '<0.01' : count(Math.round(units * 10000 / selected.total) / 100)}%
      </div>},
      ...(previous ? [{name:'vs. ' + previous.year, numeric:true, render: ([name, units]) => {
        const delta = units - previous.components[name];
        return (delta > 0 ? '+' : '') + count(delta);
      }}] : []),
    ]}/>
    <p className="panel-footnote">Choose a year to compare components. The six counts add up to the reported annual total.</p>
  </Panel>;
}

const indicators = [
  ['donors_screened', 'Donors screened'],
  ['whole_blood_collected', 'Whole blood units collected'],
  ['single_donor_platelets_collected', 'Single donor platelet units collected'],
  ['red_cells_crossmatched', 'Red cell units crossmatched'],
  ['components_prepared', 'Components prepared'],
  ['requisitions_received', 'Requisitions received'],
  ['component_units_issued', 'Component units issued'],
];
const period = row => row.start.slice(0,4) + '–' + row.end.slice(2,4);

function Bhubaneswar({ years }) {
  return <Panel title="AIIMS Bhubaneswar" description="Transfusion services · April to March">
    <DataTable label="Annual activity at AIIMS Bhubaneswar" rows={indicators} rowKey={row => row[0]} columns={[
      {name:'Activity', render: ([,label]) => <strong>{label}</strong>},
      {name:period(years[1]), numeric:true, render: ([key]) => count(years[1][key])},
      {name:period(years[0]), numeric:true, render: ([key]) => count(years[0][key])},
    ]}/>
    <div className="panel-footnote report-notes">
      <strong>Reading the figures</strong>
      <p>Both reports give identical counts for components prepared, requisitions and units issued. We show them as published.</p>
      <p>One requisition may cover several units. The difference between these counts cannot measure unmet demand.</p>
    </div>
    <div className="panel-footnote report-links">
      {years.map(row => <Source url={row.source} key={row.start}>{period(row)} report</Source>)}
    </div>
  </Panel>;
}

export function HospitalFigures({ data }) {
  return <div className="hospital-figures">
    <Surat years={data.surat}/>
    <Bhubaneswar years={data.bhubaneswar}/>
  </div>;
}

export default function HospitalReports() {
  const [theme, toggleTheme] = useTheme();
  const resource = useResource(getReports, 'Published hospital reports are unavailable.');
  return <>
    <header className="reports-header"><div>
      <Brand />
      <div className="page-actions">
        <button className="button button-small" onClick={() => window.print()} disabled={!resource.data}>
          <Printer size={16} aria-hidden="true"/>Print
        </button>
        <button className="icon-button" onClick={toggleTheme} aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' theme'}>
          {theme === 'light' ? <Moon size={18}/> : <Sun size={18}/>}
        </button>
      </div>
    </div></header>
    <main className="main-content public-reports">
      <PageHeading title="Hospital blood services" description="Published annual figures from two Indian hospitals. Current stock, shortages and transfers require daily records."/>
      <ResourceState resource={resource}>{resource.data && <HospitalFigures data={resource.data}/>}</ResourceState>
    </main>
  </>;
}
