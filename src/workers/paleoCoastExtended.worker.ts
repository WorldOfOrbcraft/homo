// The paleoCoast worker for a map in one of the site's extended projections: the same worker with those projections
// registered first (imports run before this module's body, and the body before any request arrives). The page starts
// this variant only while such a projection is chosen, so the default worker carries no projection catalogue.
import {registerExtendedProjections} from '@dajiaohuang/orbcraft/projections'
import {extendedIds} from '../../shared/map'
import './paleoCoast.worker'
registerExtendedProjections([...extendedIds])
