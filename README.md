# PerfectFFT V.1

A lightweight browser audio visualizer! This project wasn't really made to solve any particular problem, but I wanted to learn more javascripting and whatnot
If you wanna use the code though, you gotta understand what you're working with... time for some math!

So, uh, anyways, the fast Fourier transform is about a discrete Fourier transform algorithm which'll reduce the number of computations needed for *N* points from *2N^2* to *2N lg N*, where lg is the base-2 logarithm.

FFTs were first discussed by Cooley and Tukey (1965), although Gauss had actually described the critical factorization step as early as 1805 (Bergland 1969, Strang 1993). A discrete Fourier transform can be computed using an FFT by means of the Danielson-Lanczos lemma if the number of points *N* is a power of two. If the number of points *N* is not a power of two, a transform can be performed on sets of points corresponding to the prime factors of *N* which'll be slightly degraded in speed. An efficient real Fourier transform algorithm or a fast Hartley transform gives a further increase in speed by approximately a factor of two. Base-4 and base-8 fast Fourier transforms use optimized code, and can be 20-30% faster than base-2 fast Fourier transforms, buuut Prime factorization is slow when the factors are large, but discrete Fourier transforms can be made fast for *N = 2, 3, 4, 5, 7, 8, 11, 13, and 16* using the Winograd transform algorithm.

Fast Fourier transform algorithms generally fall into two classes: decimation in time, and decimation in frequency. The Cooley-Tukey FFT algorithm first rearranges the input elements in bit-reversed order, then builds the output transform (decimation in time). The basic idea is to break up a transform of length *N* into two transforms of length *N/2* using the identity

![FFT factorization](assets/fft-factorization.png)

The Sande-Tukey algorithm first transforms, then rearranges the output values... and that's pretty much the gist of it.

PerfectFFT doesn't implement a full FFT by hand in this page script, we've got *Web Audio API* which'll perform the transform internally while the audio plays. The page should connect your music player's audio element into that analyser, then read two different buffers from it:

```js
getByteFrequencyData(...)
```

```js
getByteTimeDomainData(...)
```

The analyser currently uses an FFT size of *N = 2048* in its current settings, and the frequency visualizers receive *N/2 = 1024* bins, so if the sample rate is *f_s*, then each frequency bin is spaced by approximately

*Delta f = f_s / N* , and bin *k* will represent roughly *f_k = k Delta f*

...and PerfectFFT will compress those bins into fewer on-screen bars to make the graph remain simple enough to render.

And we're done! You're welcome to look more into the code on GitHub, let me know if you'd like to see any other visualizer modes in the future.
