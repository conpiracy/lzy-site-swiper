<script lang="ts">
  import { capture } from './capture';

  type Layer = (typeof capture.boxes)[number] | (typeof capture.texts)[number] | (typeof capture.images)[number];

  const viewport = capture.viewport;

  function rectStyle(layer: Layer) {
    const style = layer.style;
    return [
      `left:${layer.rect.x}px`,
      `top:${layer.rect.y}px`,
      `width:${layer.rect.width}px`,
      `height:${layer.rect.height}px`,
      style.opacity ? `opacity:${style.opacity}` : '',
    ].filter(Boolean).join(';');
  }

  function boxStyle(layer: (typeof capture.boxes)[number]) {
    const style = layer.style;
    return [
      rectStyle(layer),
      `background:${style.backgroundImage || style.backgroundColor || 'transparent'}`,
      `border-top:${style.borderTop}`,
      `border-right:${style.borderRight}`,
      `border-bottom:${style.borderBottom}`,
      `border-left:${style.borderLeft}`,
      style.borderRadius ? `border-radius:${style.borderRadius}` : '',
      style.boxShadow ? `box-shadow:${style.boxShadow}` : '',
    ].filter(Boolean).join(';');
  }

  function textStyle(layer: (typeof capture.texts)[number]) {
    const style = layer.style;
    return [
      rectStyle(layer),
      `font-family:${style.fontFamily}`,
      `font-size:${style.fontSize}`,
      `font-weight:${style.fontWeight}`,
      `line-height:${style.lineHeight}`,
      `letter-spacing:${style.letterSpacing}`,
      `color:${style.color}`,
      `text-align:${style.textAlign}`,
      `text-transform:${style.textTransform}`,
    ].filter(Boolean).join(';');
  }

  function imageStyle(layer: (typeof capture.images)[number]) {
    const style = layer.style;
    return [rectStyle(layer), style.objectFit ? `object-fit:${style.objectFit}` : 'object-fit:cover'].filter(Boolean).join(';');
  }
</script>

<svelte:head>
  <title>{capture.title}</title>
  <meta name="description" content={`Local visible-screen recreation of ${capture.sourceUrl}`} />
</svelte:head>

<main class="shell" style={`--capture-width:${viewport.width}px;--capture-height:${viewport.height}px;`}>
  <section class="stage" aria-label="Recreated visible screen">
    {#each capture.boxes as box}
      <div class="box-layer" style={boxStyle(box)} aria-hidden={box.text ? undefined : 'true'}>{box.text}</div>
    {/each}

    {#each capture.images as image}
      <img class="image-layer" style={imageStyle(image)} src={image.src} alt={image.alt} />
    {/each}

    {#each capture.texts as text}
      {#if text.href}
        <a class="text-layer" style={textStyle(text)} href={text.href}>{text.text}</a>
      {:else}
        <div class="text-layer" style={textStyle(text)}>{text.text}</div>
      {/if}
    {/each}
  </section>
</main>
