import { useState } from 'react';
import { fulfillRequest, getBloodBanks, getRequests } from '../../shared/api';
import { errorMessage } from '../../shared/format';
import { useResource } from '../../shared/useResource';
import { Notice, PageHeading, Panel, ResourceState } from '../../shared/ui';
import RequestTable from './RequestTable';

export function BankRequests({ banks, hospitals, user, onRefresh }) {
  const resource = useResource(getRequests, 'Could not load hospital requests.');
  const facilities = useResource(getBloodBanks, 'Could not load blood bank details.', !banks);
  const [confirming, setConfirming] = useState(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState(null);
  const bankList = banks ?? facilities.data;
  const bank = bankList?.find((item) => item.name.toLowerCase() === user.full_name?.toLowerCase());

  const fulfill = async (request) => {
    setWorking(true);
    setNotice(null);
    try {
      await fulfillRequest(request.id, bank.id);
      setNotice({ tone: 'success', message: `Request #${request.id} fulfilled from ${bank.name}.` });
      setConfirming(null);
      await Promise.all([resource.reload(), onRefresh()]);
    } catch (error) {
      setNotice({ tone: 'danger', message: errorMessage(error, 'Could not fulfill the request.') });
    } finally {
      setWorking(false);
    }
  };

  const action = (request) => confirming === request.id ? <div className="table-actions">
    <button className="button button-primary button-small" disabled={working} onClick={() => fulfill(request)}
      aria-label={`Confirm fulfillment of request ${request.id}`}>{working ? 'Fulfilling…' : 'Confirm'}</button>
    <button className="button button-small" disabled={working} onClick={() => setConfirming(null)}>Cancel</button>
  </div> : <button className="button button-small" disabled={working || !bank} onClick={() => setConfirming(request.id)}
    aria-label={`Fulfill request ${request.id}`}>Fulfill</button>;

  const pending = resource.data?.filter((request) => request.status === 'pending')
    .sort((a, b) => Number(b.priority === 'urgent') - Number(a.priority === 'urgent') || a.id - b.id);

  return <>
    <PageHeading title="Hospital requests" description={bank ? `Review pending requests and fulfill them from ${bank.name}.` : 'Review pending requests across the network.'} />
    {!banks && <ResourceState resource={facilities} />}
    {bankList && !bank && <Notice tone="danger">This account is not linked to a blood bank. Contact a network administrator to enable fulfillment.</Notice>}
    {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
    <ResourceState resource={resource}>
      {pending && <Panel title="Pending fulfillment" description={`${pending.length} requests awaiting stock`}>
        <RequestTable requests={pending} hospitals={hospitals} action={action} />
      </Panel>}
    </ResourceState>
  </>;
}
