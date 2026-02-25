const MAX_SAMPLES = 100;
let ws;
const statusEl = document.getElementById('status');

// Helper to create charts
function createChart(id, labels, datasets) {
    return new Chart(document.getElementById(id).getContext('2d'), {
        type: 'line',
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            elements: { point: { radius: 0 }, line: { borderWidth: 2, tension: 0.3 } },
            scales: {
                x: { display: false },
                y: {
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#a1a1a6', font: { size: 10 } }
                }
            },
            plugins: { legend: { display: false } }
        }
    });
}

// Initialize Charts
const charts = {
    accel: createChart('accel-chart', Array(MAX_SAMPLES).fill(''), [
        { label: 'X', borderColor: '#ff3b30', data: Array(MAX_SAMPLES).fill(0) },
        { label: 'Y', borderColor: '#34c759', data: Array(MAX_SAMPLES).fill(0) },
        { label: 'Z', borderColor: '#007aff', data: Array(MAX_SAMPLES).fill(0) }
    ]),
    gyro: createChart('gyro-chart', Array(MAX_SAMPLES).fill(''), [
        { label: 'X', borderColor: '#ff3b30', data: Array(MAX_SAMPLES).fill(0) },
        { label: 'Y', borderColor: '#34c759', data: Array(MAX_SAMPLES).fill(0) },
        { label: 'Z', borderColor: '#007aff', data: Array(MAX_SAMPLES).fill(0) }
    ]),
    lid: createChart('lid-chart', Array(MAX_SAMPLES).fill(''), [
        { label: 'Angle', borderColor: '#af52de', data: Array(MAX_SAMPLES).fill(0), fill: true, backgroundColor: 'rgba(175, 82, 222, 0.1)' }
    ]),
    als: createChart('als-chart', Array(MAX_SAMPLES).fill(''), [
        { label: 'Lux', borderColor: '#ffcc00', data: Array(MAX_SAMPLES).fill(0), fill: true, backgroundColor: 'rgba(255, 204, 0, 0.1)' }
    ])
};

function updateChart(chart, values) {
    if (Array.isArray(values)) {
        values.forEach((v, i) => {
            chart.data.datasets[i].data.push(v);
            chart.data.datasets[i].data.shift();
        });
    } else {
        chart.data.datasets[0].data.push(values);
        chart.data.datasets[0].data.shift();
    }
    chart.update('none');
}

function connect() {
    ws = new WebSocket('ws://localhost:8888');

    ws.onopen = () => {
        statusEl.textContent = 'Connected';
        statusEl.className = 'connected';
    };

    ws.onclose = () => {
        statusEl.textContent = 'Disconnected';
        statusEl.className = 'disconnected';
        setTimeout(connect, 2000);
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);

        // Update Accel
        document.getElementById('accel-x').textContent = data.accel.x.toFixed(3);
        document.getElementById('accel-y').textContent = data.accel.y.toFixed(3);
        document.getElementById('accel-z').textContent = data.accel.z.toFixed(3);
        updateChart(charts.accel, [data.accel.x, data.accel.y, data.accel.z]);

        // Update Gyro
        document.getElementById('gyro-x').textContent = data.gyro.x.toFixed(1);
        document.getElementById('gyro-y').textContent = data.gyro.y.toFixed(1);
        document.getElementById('gyro-z').textContent = data.gyro.z.toFixed(1);
        updateChart(charts.gyro, [data.gyro.x, data.gyro.y, data.gyro.z]);

        // Update Lid
        document.getElementById('lid-val').textContent = data.lid.toFixed(1);
        updateChart(charts.lid, data.lid);

        // Update ALS
        document.getElementById('als-val').textContent = Math.round(data.als.lux);
        updateChart(charts.als, data.als.lux);
    };
}

connect();
