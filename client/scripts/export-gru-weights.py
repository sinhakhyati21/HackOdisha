"""One-time: convert the Keras GRU sign model (.keras) into client/public/models/gru/model.json
for the browser (client/src/lib/gru.js). Needs: pip install keras h5py numpy
Usage: python client/scripts/export-gru-weights.py path/to/best_gru_normalized.keras [label_mapping.json]"""
import base64, json, sys, zipfile, io
import h5py, numpy as np

src = sys.argv[1]
labels = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else None
with zipfile.ZipFile(src) as z:
    config = json.loads(z.read('config.json'))
    weights = h5py.File(io.BytesIO(z.read('model.weights.h5')), 'r')

def arr(path):
    a = np.asarray(weights[path], dtype='<f4')
    return {'shape': list(a.shape), 'data': base64.b64encode(a.tobytes()).decode()}

layers = [l for l in config['config']['layers'] if l['class_name'] in ('GRU', 'Dense')]
names = {'GRU': 'gru', 'Dense': 'dense'}
counters = {'GRU': 0, 'Dense': 0}
out = []
for l in layers:
    kind = l['class_name']
    key = names[kind] + ('' if counters[kind] == 0 else f'_{counters[kind]}')
    counters[kind] += 1
    c = l['config']
    if kind == 'GRU':
        assert c.get('reset_after', True), 'only reset_after=True GRUs are supported'
        base = f'layers/{key}/cell/vars'
        out.append({'type': 'gru', 'units': c['units'], 'kernel': arr(f'{base}/0'), 'recurrent': arr(f'{base}/1'), 'bias': arr(f'{base}/2'),
                    'returnSequences': c.get('return_sequences', False)})
    else:
        base = f'layers/{key}/vars'
        out.append({'type': 'dense', 'units': c['units'], 'activation': c['activation'], 'kernel': arr(f'{base}/0'), 'bias': arr(f'{base}/1')})

shape = config['config']['layers'][0]['config']['batch_shape'][1:]
model = {'input': shape, 'layers': out, 'labels': labels}
json.dump(model, open('client/public/models/gru/model.json', 'w'))
print('wrote client/public/models/gru/model.json', shape, [l['type'] for l in out])
