# Motif

Motif is a Node.js SDK and CLI for generating and editing images and video on fal. You can preview the model, request and estimated cost before spending credits.

## Language

| Term | Meaning | Terms to avoid |
| --- | --- | --- |
| **Task** | An action such as `erase`, `reframe` or `relight`. Motif selects a model for each task. | Function, capability, tool, job |
| **Model** | The provider endpoint Motif calls to perform a task. You can override Motif’s choice with a model ID. | Tool, engine, endpoint |
| **Tier** | A choice of `fast`, `balanced` or `quality`. The tier determines which models Motif considers first, based on cost, speed and quality. | Quality, mode, speed |
| **Source** | The image or video you want to change, such as a photo with an object to erase. Generating an image from text requires no source. | Input, original |
| **Reference** | An image that guides the result and stays unchanged. You can pass a reference with a request or save a tagged reference for a series. | Edit image, sample, input image |
| **Series** | A named group of related images with a shared style, reference images and local history. | Project, collection, album |
| **Series Run** | A request to generate a specific number of images from one theme in a series. | Batch, campaign |
| **Theme** | The subject or idea for a series run, such as “brutalist architecture”. | Prompt, style prompt |
| **Scene Prompt** | The instructions for one image in a series. You can write a scene prompt or let Motif generate one from the theme. | “prompt” on its own when referring to one image inside a series. |
| **Look** | A built-in visual style such as `editorial` or `still-life`. Each look adds details to the prompt about the medium, finish and what to leave out. Some looks also specify framing or a lens. Every look has a default model and aspect ratio. | Style, preset, recipe |
| **Shot** | The framing and camera angle for one image. Choose `close-up`, `full`, `wide`, `low-angle`, `high-angle` or `overhead` to override the framing in a photographic look. | Angle, composition |
| **Lens** | A focal length (`24mm`, `35mm`, `85mm` or `135mm`) or `macro` for close-ups. Your choice replaces the default lens and depth of field in a photographic look. | Focal length, camera |
| **Mood** | The lighting for a scene, such as window light or an overcast sky. You can set a mood with a photographic look or relight an existing image. | Lighting, atmosphere |

## How Motif chooses a model and applies a style

- Each task has a model ranking. Motif chooses the highest-ranked model in your tier that supports your settings. The choice depends on whether you supply a prompt and which options you select. The words in the prompt don’t influence the ranking.
- Motif checks for an explicit model first, then a look’s default model, then a model pinned for the task. When none applies, Motif uses the tier ranking.
- The `object`, `surface`, `abstract` and `illustration` looks don’t support shots, lenses or moods.
- A series can save a look and a mood for every image. Choose the shot and lens separately for each `series gen` or `series run` request. Each scene uses the generation ranking.
- Motif handles images, prompts and settings. The calling app or user tracks product identity, physical dimensions and samples.
