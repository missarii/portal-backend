import { Controller, Get, Delete, Query, Param, Headers, UseGuards, Request } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../../auth/guards/optional-jwt-auth.guard';
import { SearchService } from '../services/search.service';
import { SuggestionsQueryDto, ClearTermParamDto } from '../dto/search.dto';

@Controller('marketplace/search')
export class SearchController {
    constructor(private readonly searchService: SearchService) {}

    /**
     * GET /marketplace/search/suggestions?q=
     * - No q / empty q → last 10 history terms + 8 trending L3 categories + empty suggestions
     * - q present       → empty history/trending + up to 8 product & brand suggestions
     * Works for logged-in users (JWT) and guests (X-Guest-ID header).
     */
    @Get('suggestions')
    @UseGuards(OptionalJwtAuthGuard)
    getSuggestions(
        @Query() query: SuggestionsQueryDto,
        @Request() req: any,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        return this.searchService.getSuggestions(query.q, userId, guestId ?? null);
    }

    /**
     * DELETE /marketplace/search/history
     * Clears all search history for the authenticated user or guest.
     */
    @Delete('history')
    @UseGuards(OptionalJwtAuthGuard)
    clearAllHistory(
        @Request() req: any,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        return this.searchService.clearAllHistory(userId, guestId ?? null);
    }

    /**
     * DELETE /marketplace/search/history/:term
     * Removes all occurrences of one specific term from the user/guest history.
     */
    @Delete('history/:term')
    @UseGuards(OptionalJwtAuthGuard)
    clearOneTerm(
        @Param() param: ClearTermParamDto,
        @Request() req: any,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        return this.searchService.clearOneTerm(param.term, userId, guestId ?? null);
    }
}
