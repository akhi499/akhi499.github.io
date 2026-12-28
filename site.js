const clock = document.querySelector('#clock');
const indiaTime = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Kolkata', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
function tick() {
  clock.dateTime = new Date().toISOString();
  clock.textContent = indiaTime.format(new Date()) + ' IST';
}
tick();
setInterval(tick, 10000);

// The slider works in whole cents. Each simulated call costs a fifth of a cent.
const limit = document.querySelector('#limit');
const dots = document.querySelector('.dots');
const result = document.querySelector('#output');
for (let i = 0; i < 50; i++) dots.append(document.createElement('i'));
function simulate() {
  const count = limit.valueAsNumber * 5;
  const amount = '$' + (limit.valueAsNumber / 100).toFixed(2);
  document.querySelector('#money').value = amount;
  limit.setAttribute('aria-valuetext', amount);
  [...dots.children].forEach((dot,i) => dot.classList.toggle('allowed', i < count));
  result.innerHTML = '<strong>' + count + ' accepted</strong> · ' + (50-count) + ' blocked';
}
limit.addEventListener('input', simulate);
simulate();
