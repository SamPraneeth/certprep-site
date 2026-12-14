package org.certprep.api.content;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Loads the content into the database when the API starts (turn off with certprep.content.load-on-startup=false). */
@Component
@ConditionalOnProperty(name = "certprep.content.load-on-startup", havingValue = "true", matchIfMissing = true)
class ContentLoadRunner implements ApplicationRunner {

    private final ContentLoader loader;

    ContentLoadRunner(ContentLoader loader) {
        this.loader = loader;
    }

    @Override
    public void run(ApplicationArguments args) {
        loader.load();
    }
}
