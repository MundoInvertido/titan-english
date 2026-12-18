import {YoutubeTranscript} from 'youtube-transcript';
import {handle} from './handler.mjs';

const library = id => YoutubeTranscript.fetchTranscript(id, {lang: 'en'});

export default {fetch: req => handle(req, {fetch: (...a) => fetch(...a), library})};
