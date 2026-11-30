export default function Brand() {
  return <div className="brand">
    <img src={process.env.PUBLIC_URL + '/bloodbank-mark.svg'} width="40" height="40" alt="" />
    <span>BloodBank<span className="brand-pro"> Pro</span></span>
  </div>;
}
