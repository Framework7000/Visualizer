# needs: gn_ai numpy PIL torch
"""diffusers, practice size: paints soft colors that come from your words."""
import hashlib
import numpy as np
from gn_ai import Obj, tell


class DiffusionPipeline:
    _gn_hide = True

    @classmethod
    def from_pretrained(cls, name='', **k):
        tell('picture model')
        return cls()

    def to(self, *a):
        return self

    enable_attention_slicing = enable_model_cpu_offload = lambda self, *a: None

    def __call__(self, prompt='', height=256, width=256, num_images_per_prompt=1, **k):
        from PIL import Image
        out = []
        for n in range(num_images_per_prompt):
            r = np.random.RandomState(int(hashlib.md5(('%s%d' % (prompt, n)).encode()).hexdigest()[:8], 16))
            y, x = np.mgrid[0:1:height * 1j, 0:1:width * 1j]
            im = np.stack([sum(np.exp(-((x - r.rand()) ** 2 + (y - r.rand()) ** 2) / (0.02 + 0.1 * r.rand())) * r.rand() for _ in range(5)) for _ in range(3)], -1)
            out.append(Image.fromarray((im / im.max() * 255).astype('uint8')))
        return Obj(images=out)


StableDiffusionPipeline = StableDiffusionXLPipeline = AutoPipelineForText2Image = FluxPipeline = DiffusionPipeline
