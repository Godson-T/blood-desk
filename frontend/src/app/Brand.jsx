export default function Brand() {
  return <div className="brand">
    <img src={process.env.PUBLIC_URL + '/bloodbank-mark.svg?v=mint-route'} width="36" height="39" alt="" />
    <span>The Blood Desk</span>
  </div>;
}
