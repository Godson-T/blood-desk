import { getBloodBanks } from '../../shared/api';
import { useResource } from '../../shared/useResource';
import { Notice, PageHeading } from '../../shared/ui';
import RequestTable from './RequestTable';

export function BankRequests({ banks, hospitals, user, onRefresh, readOnly }) {
  const facilities = useResource(getBloodBanks, 'Could not load blood bank details.', !banks);
  const bankList = banks ?? facilities.data;
  const bank = bankList?.find(item => item.id === user.blood_bank_id);
  const unlinked = user.role === 'bloodbank' && !user.blood_bank_id;
  return <>
    <PageHeading title="Hospital requests" description={bank ? `Requests assigned to ${bank.name}.` : 'Review hospital requests and their outcomes.'} />
    {unlinked ? <Notice tone="danger">Ask an administrator to link your account to a blood bank.</Notice> :
      <RequestTable user={user} hospitals={hospitals} banks={bankList} readOnly={readOnly} onRefresh={onRefresh} />}
  </>;
}
