/* Start page and boot. */
'use strict';
Products.home = {
  title: 'MyBDC', homeHash: '#/', shell: 'orca', nav: () => [{ label: 'Start', icon: 'home', href: '#/' }, { label: 'BDC Cockpit', icon: 'database', href: '#/bdc' }, { label: 'SAP for Me', icon: 'product', href: '#/forme' }],
  drawShell(ctx, nav) { Orca.draw(this, ctx, nav, []); }, markNav: (ctx, nav) => Orca.mark(ctx, nav), onPage() { Orca.title([{ label: 'MyBDC' }]); }, profile: el => Products.bdc.profile(el),
  page: () => ({ cls: 'opage', html: `<div class="obody"><h1 class="osth">MyBDC</h1><p class="ostp">A practice copy of SAP Business Data Cloud with sample data. Everything you do stays in this browser. It is not made by SAP.</p>
    <h2 class="oh2">Ready to use</h2><div class="ocards"><a class="ocard" href="#/bdc"><div class="och"><span class="oic-box">${oic('database')}</span><div><b>BDC Cockpit</b><span>SAP Business Data Cloud</span></div></div><p>Install intelligent content, activate data products, check systems and follow the data loads.</p></a>
      <a class="ocard" href="#/forme"><div class="och"><span class="oic-box">${oic('product')}</span><div><b>SAP for Me</b><span>Provisioning and formations</span></div></div><p>Provision the cockpit and its applications, assign capacity units, and connect your systems in a formation.</p></a></div>
    <h2 class="oh2">Try these first</h2><div class="opanel"><ol class="otry">
      <li>Open <a href="#/bdc/content/i-wci">Working Capital Insights</a>, then choose <b>Open</b> to see its story.</li>
      <li>Activate the data products of <a href="#/bdc/content/fio">SAP Financial Operations</a> with <b>Manage Package</b>, then watch them in <a href="#/bdc/monitoring">Monitoring</a>.</li>
      <li>Activate <a href="#/bdc/content/sal">SAP Sales</a> and solve the <b>Action Required</b> result.</li>
      <li>Install <a href="#/bdc/content/wfi">Core Workforce Insights</a>. Its first installation fails, so you can practise <b>Repair</b>.</li>
      <li>Update <a href="#/bdc/content/i-chr">SAP Core HR and Payroll</a> to the new version.</li>
      <li>Set up your own cockpit: in <a href="#/forme/bdc/apps">SAP for Me</a> select the entitlement system <b>BestRun Sandbox</b> and choose <b>Enable now</b>. Then create a formation for it.</li></ol></div></div>` }),
};
loadState(); (window.AFTER_LOAD || []).forEach(f => { try { f(); } catch (e) { console.error(e); } }); save(); B.theme();
render();
