const observerOptions = {
                threshold: 0.1
            };

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('active');
        }
    });
}, observerOptions);

document.querySelectorAll('.scroll-reveal').forEach(el => observer.observe(el));

document.getElementById('go-left-btn').addEventListener('click', () => {
    document.getElementById('people_container').scrollBy({ left: -340, behavior: 'smooth' });
});
document.getElementById('go-right-btn').addEventListener('click', () => {
    document.getElementById('people_container').scrollBy({ left: 340, behavior: 'smooth' });
});